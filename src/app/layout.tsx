import "@fontsource-variable/manrope";
import "../ui/base.css";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Relay · Delivery recovery",
  description: "Delivery recovery workspace",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
