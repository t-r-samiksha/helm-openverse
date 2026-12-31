"use client";
import { apiFetch } from "@/app/lib/apiFetch";

import { useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { btn } from "../ui";

export default function DocumentUploadButton({
  projectId,
  onUploaded,
  onError,
}: {
  projectId: string;
  onUploaded: () => void;
  onError: (text: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();

      const formData = new FormData();
      formData.append("file", file);
      if (user?.id) formData.append("uploaded_by", user.id);

      const res = await apiFetch(`/api/projects/${projectId}/documents`, {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        onError(data.error || "Could not add the document.");
        return;
      }

      onUploaded();
    } catch {
      onError("Could not add the document. Please try again.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <>
      <input ref={inputRef} type="file" accept=".txt,.md,.pdf,.docx" className="hidden" onChange={handleFile} />
      <button
        onClick={() => inputRef.current?.click()}
        disabled={uploading}
        className={btn.second}
      >
        {uploading ? "Adding..." : "Add a document"}
      </button>
    </>
  );
}
