import { Button } from "./button";

export function LoadError({ subject, retry, busy }: {
  subject: string;
  retry: () => void;
  busy?: boolean;
}) {
  return (
    <div className="load-error">
      <p role="alert">{subject} belum bisa dimuat.</p>
      <Button type="button" variant="outline" onClick={retry} disabled={busy}>
        {busy ? "Memuat…" : "Coba lagi"}
      </Button>
    </div>
  );
}
