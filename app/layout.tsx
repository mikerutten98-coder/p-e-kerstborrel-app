import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kerstborrel Song Bingo",
  description: "A personal music bingo card from the Kerstborrel playlist.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
