import { permanentRedirect } from "next/navigation";

export default async function LegacySharedNoteRedirect({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  permanentRedirect(`/share/${encodeURIComponent(slug)}`);
}
