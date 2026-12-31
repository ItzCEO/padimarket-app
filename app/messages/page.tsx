"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { createSupabaseClient } from "@/lib/supabase-client";

type Message = {
  id: string;
  product_id: string | null;
  sender_id: string;
  receiver_id: string;
  body: string | null;
  created_at: string;
};

type Product = {
  id: string;
  title: string;
  seller_id: string | null;
  seller_name: string | null;
};

type Conversation = {
  key: string;
  productId: string;
  otherUserId: string;
  otherUserName: string;
  productTitle: string;
  isCurrentUserSeller: boolean;
  messages: Message[];
};

export default function MessagesPage() {
  const supabase = createSupabaseClient();

  const [userId, setUserId] = useState<string | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const selectedKeyRef = useRef<string | null>(null);
  const [newMessage, setNewMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    selectedKeyRef.current = selectedKey;
  }, [selectedKey]);

  const loadMessages = useCallback(async () => {
    const { data: userData } = await supabase.auth.getUser();

    if (!userData.user) {
      setError("Please sign in to view your messages.");
      return;
    }

    const currentUserId = userData.user.id;
    setUserId(currentUserId);

    const { data: messageData, error: messageError } = await supabase
      .from("messages")
      .select("*")
      .or(`sender_id.eq.${currentUserId},receiver_id.eq.${currentUserId}`)
      .order("created_at", { ascending: true });

    if (messageError) {
      setError(messageError.message);
      return;
    }

    const allMessages = (messageData ?? []) as Message[];
    const grouped: Record<string, Message[]> = {};

    for (const message of allMessages) {
      const otherUserId =
        message.sender_id === currentUserId
          ? message.receiver_id
          : message.sender_id;

      const productKey = message.product_id ?? "general";
      const key = `${productKey}__${otherUserId}`;

      if (!grouped[key]) {
        grouped[key] = [];
      }

      grouped[key].push(message);
    }

    const productIds = Array.from(
      new Set(
        allMessages
          .map((message) => message.product_id)
          .filter((id): id is string => Boolean(id))
      )
    );

    const products = new Map<string, Product>();
    if (productIds.length > 0) {
      const { data: productData } = await supabase
        .from("products")
        .select("id, title, seller_id, seller_name")
        .in("id", productIds);

      for (const product of (productData ?? []) as Product[]) {
        products.set(product.id, product);
      }
    }

    const otherUserIds = Array.from(
      new Set(
        allMessages.map((message) =>
          message.sender_id === currentUserId
            ? message.receiver_id
            : message.sender_id
        )
      )
    ).filter((id) => id && id !== currentUserId);

    const nameEntries = await Promise.all(
      otherUserIds.map(async (id) => {
        const { data } = await supabase.rpc("get_user_display_name", {
          user_id: id,
        });

        return [id, (data as string | null) ?? "User"] as const;
      })
    );

    const names = new Map(nameEntries);

    const conversationList: Conversation[] = Object.entries(grouped)
      .map(([key, conversationMessages]) => {
        const first = conversationMessages[0];
        const productId = first.product_id ?? "";
        const otherUserId =
          first.sender_id === currentUserId
            ? first.receiver_id
            : first.sender_id;

        const product = products.get(productId);
        const isCurrentUserSeller = product?.seller_id === currentUserId;

        const otherUserName = isCurrentUserSeller
          ? names.get(otherUserId) || "Buyer"
          : product?.seller_name || names.get(otherUserId) || "Seller";

        return {
          key,
          productId,
          otherUserId,
          otherUserName,
          productTitle: product?.title || "Product chat",
          isCurrentUserSeller,
          messages: conversationMessages,
        };
      })
      .sort((a, b) => {
        const aTime = new Date(
          a.messages[a.messages.length - 1]?.created_at ?? 0
        ).getTime();
        const bTime = new Date(
          b.messages[b.messages.length - 1]?.created_at ?? 0
        ).getTime();
        return bTime - aTime;
      });

    setConversations(conversationList);

    if (
      conversationList.length > 0 &&
      (!selectedKeyRef.current ||
        !conversationList.some((c) => c.key === selectedKeyRef.current))
    ) {
      setSelectedKey(conversationList[0].key);
    }
  }, [supabase]);

  useEffect(() => {
    loadMessages();

    const timer = setInterval(loadMessages, 4000);

    return () => clearInterval(timer);
  }, [loadMessages]);

  const selectedConversation = conversations.find(
    (conversation) => conversation.key === selectedKey
  );

  async function handleSend() {
    if (!userId || !selectedConversation) return;
    if (!newMessage.trim()) return;

    if (selectedConversation.otherUserId === userId) {
      setError("You cannot send a message to yourself.");
      return;
    }

    setSending(true);
    setError(null);

    const { error: insertError } = await supabase.from("messages").insert({
      product_id: selectedConversation.productId || null,
      sender_id: userId,
      receiver_id: selectedConversation.otherUserId,
      body: newMessage.trim(),
    });

    if (insertError) {
      setError(insertError.message);
      setSending(false);
      return;
    }

    setNewMessage("");
    await loadMessages();
    setSending(false);
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        padding: 24,
        background: "var(--pm-bg)",
        color: "var(--pm-text)",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <Link
            href="/"
            style={{
              padding: "8px 14px",
              borderRadius: 999,
              border: "1px solid var(--pm-border)",
              background: "var(--pm-surface)",
              color: "var(--pm-text)",
              textDecoration: "none",
              fontWeight: 600,
              fontSize: 14,
            }}
          >
            ← Back to homepage
          </Link>
          <h1 style={{ margin: 0 }}>Messages</h1>
        </div>
      </div>

      {error && <p style={{ color: "#ef4444", marginTop: 12 }}>{error}</p>}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "320px 1fr",
          gap: 20,
          marginTop: 24,
        }}
      >
        <div>
          <h2>Conversations</h2>

          {conversations.length === 0 && <p>No messages yet.</p>}

          {conversations.map((conversation) => {
            const latestMessage =
              conversation.messages[conversation.messages.length - 1];

            return (
              <button
                key={conversation.key}
                onClick={() => setSelectedKey(conversation.key)}
                style={{
                  display: "block",
                  width: "100%",
                  textAlign: "left",
                  padding: 14,
                  marginBottom: 10,
                  borderRadius: 12,
                  border: "1px solid var(--pm-border)",
                  background:
                    selectedKey === conversation.key
                      ? "rgba(11, 158, 119, 0.12)"
                      : "var(--pm-surface)",
                  color: "var(--pm-text)",
                  cursor: "pointer",
                }}
              >
                <strong>{conversation.otherUserName}</strong>
                <p style={{ margin: "4px 0 0", fontSize: 13 }}>
                  {conversation.productTitle}
                </p>
                <p style={{ margin: "6px 0 0", fontSize: 14 }}>
                  {latestMessage.body || "Sent an attachment"}
                </p>
              </button>
            );
          })}
        </div>

        <div
          style={{
            border: "1px solid var(--pm-border)",
            borderRadius: 16,
            background: "var(--pm-surface)",
            display: "flex",
            flexDirection: "column",
            minHeight: 520,
          }}
        >
          {!selectedConversation ? (
            <div style={{ padding: 24 }}>
              <p>Select a conversation to reply.</p>
            </div>
          ) : (
            <>
              <div
                style={{
                  padding: 16,
                  borderBottom: "1px solid var(--pm-border)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                }}
              >
                <div>
                  <strong>{selectedConversation.otherUserName}</strong>
                  <p style={{ margin: "4px 0 0", fontSize: 13 }}>
                    {selectedConversation.productTitle}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedKey(null)}
                  style={{
                    padding: "6px 12px",
                    borderRadius: 999,
                    border: "1px solid var(--pm-border)",
                    background: "var(--pm-bg)",
                    color: "var(--pm-text)",
                    fontSize: 13,
                    cursor: "pointer",
                  }}
                >
                  ← Close chat
                </button>
              </div>

              <div
                style={{
                  flex: 1,
                  overflowY: "auto",
                  padding: 20,
                  display: "flex",
                  flexDirection: "column",
                  gap: 12,
                }}
              >
                {selectedConversation.messages.map((message) => {
                  const isMine = message.sender_id === userId;

                  return (
                    <div
                      key={message.id}
                      style={{
                        alignSelf: isMine ? "flex-end" : "flex-start",
                        maxWidth: "70%",
                        padding: "12px 16px",
                        borderRadius: 18,
                        background: isMine ? "#0b9e77" : "var(--pm-bg)",
                        color: isMine ? "white" : "var(--pm-text)",
                        border: isMine ? "none" : "1px solid var(--pm-border)",
                      }}
                    >
                      <strong style={{ fontSize: 12, opacity: 0.85 }}>
                        {isMine
                          ? "You"
                          : selectedConversation.otherUserName}
                      </strong>

                      <p style={{ margin: "4px 0 0" }}>
                        {message.body || "Sent an attachment"}
                      </p>
                    </div>
                  );
                })}
              </div>

              <div
                style={{
                  display: "flex",
                  gap: 10,
                  padding: 16,
                  borderTop: "1px solid var(--pm-border)",
                }}
              >
                <input
                  value={newMessage}
                  onChange={(event) => setNewMessage(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      handleSend();
                    }
                  }}
                  placeholder={`Message ${selectedConversation.otherUserName}`}
                  style={{
                    flex: 1,
                    padding: "12px 16px",
                    borderRadius: 999,
                    border: "1px solid var(--pm-border)",
                    background: "var(--pm-bg)",
                    color: "var(--pm-text)",
                  }}
                />

                <button
                  onClick={handleSend}
                  disabled={sending}
                  style={{
                    padding: "12px 18px",
                    borderRadius: 999,
                    border: 0,
                    background: "#0b9e77",
                    color: "white",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  {sending ? "..." : "Send"}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </main>
  );
}