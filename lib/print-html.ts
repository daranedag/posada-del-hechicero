/**
 * Imprime un documento en un marco aparte: el menú y los colores de la página no llegan al papel.
 * `rollWidth` (mm) ajusta el largo de la página al contenido, para impresoras de rollo.
 */
export function printHtml(html: string, title: string, rollWidth?: number) {
  const frame = document.createElement("iframe");
  frame.title = title;
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  frame.onload = () => {
    const view = frame.contentWindow;
    if (!view) return;
    if (rollWidth) {
      const height = Math.ceil(view.document.body.getBoundingClientRect().height * 25.4 / 96) + 4;
      const style = view.document.createElement("style");
      style.textContent = `@page{size:${rollWidth}mm ${Math.max(height, rollWidth + 1)}mm;margin:0}`;
      view.document.head.append(style);
    }
    view.onafterprint = () => setTimeout(() => frame.remove(), 500);
    view.focus(); view.print();
  };
  frame.srcdoc = html;
  document.body.append(frame);
}
