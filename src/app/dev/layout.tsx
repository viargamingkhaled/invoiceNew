import { notFound } from 'next/navigation';

// Developer-only pages: never reachable in production
export default function DevLayout({ children }: { children: React.ReactNode }) {
  if (process.env.NODE_ENV === 'production') notFound();
  return <>{children}</>;
}
