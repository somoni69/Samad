import type { Metadata } from "next";
import HomePage from "@/app/app/page";

export const metadata: Metadata = { title: "Главная" };

export default function CrmHomePage() {
  return <HomePage />;
}
