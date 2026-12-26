import type { Metadata } from 'next';
import { AdminMediaManager } from '@/components/admin/AdminMediaManager';

export const metadata: Metadata = {
  title: 'Media Hub Manager · NaFFS Admin',
};

export default function AdminMediaPage() {
  return <AdminMediaManager />;
}
