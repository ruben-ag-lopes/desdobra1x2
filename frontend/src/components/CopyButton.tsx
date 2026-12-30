import { Check, Copy } from "lucide-react";
import { useRef, useState } from "react";

interface Props {
  text: string;
  label: string;
  disabled?: boolean;
}

async function copyToClipboard(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Clipboard API unavailable (e.g. non-secure context): fall back to a temporary textarea.
    const area = document.createElement("textarea");
    area.value = text;
    document.body.appendChild(area);
    area.select();
    try {
      if (!document.execCommand("copy")) throw new Error("Falha ao copiar");
    } finally {
      area.remove();
    }
  }
}

export function CopyButton({ text, label, disabled }: Props) {
  const timer = useRef<number | undefined>(undefined);
  const [message, setMessage] = useState("");

  async function handleClick() {
    try {
      await copyToClipboard(text);
      setMessage("Copiado");
    } catch {
      setMessage("Seleciona o texto e copia manualmente.");
    }
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMessage(""), 3000);
  }

  return (
    <>
      <button onClick={handleClick} disabled={disabled}>
        {message === "Copiado" ? <Check aria-hidden /> : <Copy aria-hidden />} {label}
      </button>
      <span className="toast" role="status">
        {message}
      </span>
    </>
  );
}
