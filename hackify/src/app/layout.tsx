import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { VoiceAssistantProvider } from "@/components/VoiceAssistantProvider";
import { AppShell } from "@/components/AppShell";
import { FloatingVoiceAssistant } from "@/components/FloatingVoiceAssistant";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono" });

export const metadata: Metadata = {
  title: "Hackify — Voice-Enabled Hackathon & Event Discovery Agent",
  description:
    "Discover hackathons, symposiums, workshops, and coding competitions, analyze original event pages with Gemini AI, check team Google Calendar availability, and control everything by voice.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${mono.variable}`}>
      <body className="font-sans antialiased">
        <VoiceAssistantProvider>
          <AppShell>{children}</AppShell>
          <FloatingVoiceAssistant />
        </VoiceAssistantProvider>
      </body>
    </html>
  );
}
