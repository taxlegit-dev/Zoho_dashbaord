import "./globals.css";

export const metadata = {
  title: "FlowIQ · Zoho dashboard",
  description: "Every rupee at risk, found and fixed in one click.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
