"use client";

import { ArrowDown, ArrowUp, Moon, Sun } from "lucide-react";
import { useState } from "react";
import { saveSiteAppearanceAction } from "@/app/admin/sitio/actions";
import { FormSubmitButton } from "@/components/form-submit-button";
import {
  DEFAULT_SECTION_ORDERS, HOME_SECTIONS, SITE_TEMPLATES, SITE_TEMPLATE_IDS, templateOrderKey,
  type SiteTemplate, type TemplateOrders,
} from "@/lib/site-appearance";

export function SiteTemplateEditor({ activeTemplate, initialOrders, hasSingles }: {
  activeTemplate: SiteTemplate;
  initialOrders: TemplateOrders;
  hasSingles: boolean;
}) {
  const [template, setTemplate] = useState(activeTemplate);
  const [orders, setOrders] = useState(initialOrders);
  const [mode, setMode] = useState<"light" | "dark">("dark");
  const [announcement, setAnnouncement] = useState("");
  const order = orders[template];

  function move(index: number, direction: -1 | 1) {
    const position = index + direction;
    if (position < 0 || position >= order.length) return;
    const next = [...order];
    [next[index], next[position]] = [next[position], next[index]];
    setOrders({ ...orders, [template]: next });
    setAnnouncement(`${HOME_SECTIONS[next[position]]}, posición ${position + 1} de ${next.length}.`);
  }

  return (
    <form action={saveSiteAppearanceAction} className="pdh-panel p-5 sm:p-7" aria-labelledby="appearance-title">
      <h2 id="appearance-title" className="text-3xl">Diseño de la portada</h2>
      <p className="mt-2 text-sm text-muted-foreground">Elige una distribución y ordena sus secciones. Todas usan la identidad oficial; el tema oscuro es el principal y cada visitante puede elegir el claro.</p>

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
        <legend className="pdh-label">Orden de secciones de {SITE_TEMPLATES[template].name}</legend>
        <ol className="mt-3 divide-y divide-foreground/10 rounded-xl border border-foreground/10 bg-background/50">
          {order.map((section, index) => (
            <li key={section} className="flex items-center justify-between gap-2 px-3 py-1.5 sm:px-4">
              <span className="flex items-center gap-2 text-sm font-semibold">
                <span aria-hidden="true" className="w-4 shrink-0 text-center text-xs tabular-nums text-muted-foreground">{index + 1}</span>
                <span>{HOME_SECTIONS[section]}{section === "singles" && !hasSingles && <span className="ml-2 text-xs font-normal text-muted-foreground">Sin enlace</span>}</span>
              </span>
              <span className="flex shrink-0 gap-1">
                {([-1, 1] as const).map((direction) => {
                  const label = `${direction === -1 ? "Subir" : "Bajar"} ${HOME_SECTIONS[section]}`;
                  return <button key={direction} type="button" aria-disabled={direction === -1 ? index === 0 : index === order.length - 1} onClick={() => move(index, direction)} aria-label={label} title={label} className="pdh-order-button">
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
    </form>
  );
}
