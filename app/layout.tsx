import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'LastmileOS — Delivery Operations', description: 'Zone-aware pricing, dispatch, and delivery tracking in one control room.' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}</body></html>; }
