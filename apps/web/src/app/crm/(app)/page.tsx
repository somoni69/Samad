import type { Metadata } from "next";
import HomePage from "@/screens/home";

export const metadata: Metadata = { title: "Главная" };

export default function CrmHomePage() {
  return <HomePage />;
}
