import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Between Swells | Charleston surf windows",
  description: "Explore surf windows and compare swell, wind and tide across four Charleston-area breaks.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
