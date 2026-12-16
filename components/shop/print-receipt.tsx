"use client";
export function PrintReceipt({ text, id, label = "Descargar confirmación", filename }: { text: string; id: string; label?: string; filename?: string }) {
  function download() {
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = filename ?? `compra-${id}.txt`; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <button type="button" className="pdh-button-secondary" onClick={download}>{label}</button>;
}
