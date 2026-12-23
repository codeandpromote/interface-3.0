import { PublicQRForm } from '@/components/qr/PublicQRForm';

export default async function PartnerQrPage({
  params,
}: {
  params: Promise<{ partnerCode: string }>;
}) {
  const { partnerCode } = await params;
  return <PublicQRForm partnerCode={decodeURIComponent(partnerCode)} />;
}
