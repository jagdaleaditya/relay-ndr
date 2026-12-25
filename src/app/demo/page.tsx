import { demoCases } from "../../server/demo";
import Review from "./review";
import "../globals.css";
import "./demo.css";
export const metadata = {
  title: "Relay · Interactive demo",
  robots: { index: false },
};
export default async function Demo() {
  return <Review cases={await demoCases()} />;
}
