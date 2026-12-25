"use client";

import { AdminActionForm } from "@/components/admin-action-form";
import { ArrowDown, ArrowUp, Moon, Sun } from "lucide-react";
import { useState } from "react";
import { saveSiteAppearanceAction } from "@/app/admin/sitio/actions";
import { FormSubmitButton } from "@/components/form-submit-button";
import {
  DEFAULT_SECTION_ORDERS, HOME_SECTIONS, SITE_TEMPLATES, SITE_TEMPLATE_IDS, templateOrderKey,
  type HomeSection, type SiteTemplate, type TemplateOrders,
} from "@/lib/site-appearance";

export function SiteTemplateEditor({ activeTemplate, initialOrders }: {
  activeTemplate: SiteTemplate;
  initialOrders: TemplateOrders;
}) {
  const [template, setTemplate] = useState(activeTemplate);
  const [orders, setOrders] = useState<TemplateOrders>(() => Object.fromEntries(
    SITE_TEMPLATE_IDS.map(id => [id, ["hero", ...initialOrders[id].filter(section => section !== "hero")] as HomeSection[]]),
  ) as TemplateOrders);
  const [mode, setMode] = useState<"light" | "dark">("dark");
  const [announcement, setAnnouncement] = useState("");
  const order = orders[template];
  const visitOrder = order.filter(section => section !== "hero" && section !== "calendar");

  function move(index: number, direction: -1 | 1) {
    const position = index + direction;
    if (index < 0 || position < 0 || position >= visitOrder.length) return;
    const next = [...order];
    const from = next.indexOf(visitOrder[index]), to = next.indexOf(visitOrder[position]);
    [next[from], next[to]] = [next[to], next[from]];
    setOrders({ ...orders, [template]: next });
    setAnnouncement(`${HOME_SECTIONS[next[to]]}, posición ${position + 1} de ${visitOrder.length}.`);
  }

  return (
    <AdminActionForm action={saveSiteAppearanceAction} className="pdh-panel p-5 sm:p-7" aria-labelledby="appearance-title">
      <h2 id="appearance-title" className="text-3xl">Diseño de la portada</h2>
      <p className="mt-2 text-sm text-muted-foreground">Elige el diseño de la portada. La tienda y las publicaciones de Instagram se muestran en el inicio; puedes ordenar la información de visita de la página Nosotros.</p>

      <fieldset className="mt-6">
        <legend className="pdh-label">Vista previa</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" className="pdh-preview-mode" aria-pressed={mode === "light"} onClick={() => setMode("light")}><Sun size={16} aria-hidden="true" /> Claro</button>
          <button type="button" className="pdh-preview-mode" aria-pressed={mode === "dark"} onClick={() => setMode("dark")}><Moon size={16} aria-hidden="true" /> Oscuro</button>
        </div>
      </fieldset>

      <fieldset className="mt-5">
        <legend className="sr-only">Template de la portada</legend>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {SITE_TEMPLATE_IDS.map((id) => (
            <label key={id} className="pdh-template-option relative cursor-pointer overflow-hidden rounded-xl border border-foreground/15 bg-card">
              <input name="template" type="radio" value={id} checked={template === id} onChange={() => { setTemplate(id); setAnnouncement(""); }} className="sr-only" />
              <span data-template-preview={id} data-preview-mode={mode} className="pdh-template-preview" aria-hidden="true">
                <span className="pdh-preview-copy"><span /><span /><span /></span>
                <span className="pdh-preview-photo" />
                <span className="pdh-preview-strip" />
              </span>
              <span className="block px-3 pb-4 pt-3">
                <span className="block text-sm font-bold">{SITE_TEMPLATES[id].name}</span>
                <span className="mt-1 block text-xs leading-5 text-muted-foreground">{SITE_TEMPLATES[id].description}</span>
                {id === activeTemplate && <span className="mt-2 block text-xs font-bold text-link">Publicado</span>}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="mt-7 max-w-2xl">
        <legend className="pdh-label">Orden de secciones de Nosotros</legend>
        <ol className="mt-3 divide-y divide-foreground/10 rounded-xl border border-foreground/10 bg-background/50">
          {visitOrder.map((section, index) => (
            <li key={section} className="flex items-center justify-between gap-2 px-3 py-1.5 sm:px-4">
              <span className="flex items-center gap-2 text-sm font-semibold">
                <span aria-hidden="true" className="w-4 shrink-0 text-center text-xs tabular-nums text-muted-foreground">{index + 1}</span>
                <span>{HOME_SECTIONS[section]}</span>
              </span>
              <span className="flex shrink-0 gap-1">
                {([-1, 1] as const).map((direction) => {
                  const label = `${direction === -1 ? "Subir" : "Bajar"} ${HOME_SECTIONS[section]}`;
                  return <button key={direction} type="button" aria-disabled={direction === -1 ? index === 0 : index === visitOrder.length - 1} onClick={() => move(index, direction)} aria-label={label} title={label} className="pdh-order-button">
                    {direction === -1 ? <ArrowUp size={16} aria-hidden="true" /> : <ArrowDown size={16} aria-hidden="true" />}
                  </button>;
                })}
              </span>
            </li>
          ))}
        </ol>
        <p role="status" className="sr-only">{announcement}</p>
        <button type="button" onClick={() => { setOrders({ ...orders, [template]: DEFAULT_SECTION_ORDERS[template] }); setAnnouncement("Orden predeterminado restaurado."); }} className="mt-3 text-sm font-bold text-link underline underline-offset-4">
          Restablecer orden de este template
        </button>
      </fieldset>

      {SITE_TEMPLATE_IDS.map((id) => orders[id].join(",") !== initialOrders[id].join(",") && (
        <input key={id} type="hidden" name={templateOrderKey(id)} value={orders[id].join(",")} />
      ))}
      <div className="mt-6 flex justify-end"><FormSubmitButton label="Guardar y publicar diseño" /></div>
    </AdminActionForm>
  );
}
