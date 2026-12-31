import type { Metadata } from "next";
import { DemoNotice } from "./demo-notice";
import "./globals.css";
import { Tank } from "./tank";

export const metadata: Metadata = {
  title: "読書記録",
  description: "読んだ本・読みたい本を記録する",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ja">
      <body>
        <div className="screen">
          <Tank />
          <DemoNotice />
          {children}
        </div>
      </body>
    </html>
  );
}
