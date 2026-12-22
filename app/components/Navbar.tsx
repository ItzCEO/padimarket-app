"use client";

import Link from "next/link";
import NotificationBell from "./NotificationBell";

export default function Navbar() {
  return (
    <header className="site-navbar">
      <div className="shell navbar-inner">
        <nav className="desktop-nav">
          <Link href="/favourites" className="nav-icon">
            ❤️
          </Link>

          <NotificationBell />

          <a href="/help">Help</a>
        </nav>
      </div>
    </header>
  );
}