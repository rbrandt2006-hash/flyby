import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { FileText, Loader2, Paperclip, X, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { backend } from "@/integrations/backend/client";

export interface Receipt {
  url: string;
  name: string;
}

const ACCEPTED = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
const MAX_BYTES = 10 * 1024 * 1024;

/**
 * Upload a receipt (a photo or a PDF) to the backend's receipt storage.
 * The file is saved under a random name in the uploader's own folder, so its
 * link can't be guessed. Returns the link and the file's original name.
 */
async function uploadReceipt(file: File): Promise<Receipt> {
  if (!ACCEPTED.includes(file.type)) {
    throw new Error("Use a photo (JPG, PNG or WebP) or a PDF.");
  }
  if (file.size > MAX_BYTES) {
    throw new Error("That file is over 10 MB.");
  }
  const ext = file.type === "application/pdf" ? "pdf" : file.type.split("/")[1].replace("jpeg", "jpg");
  const key = `${crypto.randomUUID()}.${ext}`;
  const { data, error } = await backend.storage.from("receipts").upload(key, file, { contentType: file.type });
  if (error || !data?.path) throw new Error(error?.message || "The receipt couldn't be uploaded.");
  const { data: link } = backend.storage.from("receipts").getPublicUrl(data.path);
  return { url: link.publicUrl, name: file.name.slice(0, 120) || `receipt.${ext}` };
}

interface ReceiptFieldProps {
  receipt: Receipt | null;
  onChange: (receipt: Receipt | null) => void;
}

/** Attach, view or remove a receipt. */
export function ReceiptField({ receipt, onChange }: ReceiptFieldProps) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      onChange(await uploadReceipt(file));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The receipt couldn't be uploaded.");
    } finally {
      setUploading(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <>
      <input
        ref={input}
        type="file"
        accept={ACCEPTED.join(",")}
        className="hidden"
        onChange={(e) => pick(e.target.files?.[0])}
      />
      {receipt ? (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-primary/5 border border-primary/20">
          <FileText className="w-4 h-4 text-primary shrink-0" />
          <a
            href={receipt.url}
            target="_blank"
            rel="noreferrer"
            className="text-sm flex-1 min-w-0 truncate hover:underline"
            title="Open receipt"
          >
            {receipt.name}
          </a>
          <a href={receipt.url} target="_blank" rel="noreferrer" aria-label="Open receipt"
             className="p-1.5 rounded-md hover:bg-muted text-muted-foreground">
            <ExternalLink className="w-4 h-4" />
          </a>
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => onChange(null)} aria-label="Remove receipt">
            <X className="w-4 h-4" />
          </Button>
        </div>
      ) : (
        <Button
          type="button"
          variant="outline"
          className="w-full gap-2"
          disabled={uploading}
          onClick={() => input.current?.click()}
        >
          {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Paperclip className="w-4 h-4" />}
          {uploading ? "Uploading…" : "Upload receipt"}
        </Button>
      )}
    </>
  );
}
