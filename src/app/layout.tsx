import "@fontsource-variable/manrope";
import "./globals.css";
export const metadata = {
  title: "Relay · System status",
  description: "Delivery recovery workspace",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
