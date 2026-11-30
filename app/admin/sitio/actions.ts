"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/admin";
import { ACTIVE_TEMPLATE_KEY, FOOTER_DESCRIPTION_KEY, FOOTER_DESCRIPTION_MAX_LENGTH, HERO_MODE_KEY, SINGLES_MOXFIELD_KEY } from "@/lib/data/site-appearance";
import { SITE_SECTION_KEYS } from "@/lib/data/site-content";
import { adminDb } from "@/lib/db/admin";
import { getImageKitAsset } from "@/lib/imagekit";
import { isCompleteSectionOrder, isHeroMode, isSiteTemplate, moxfieldLinks, readSectionOrder, SITE_TEMPLATES, SITE_TEMPLATE_IDS, templateOrderKey } from "@/lib/site-appearance";

const sectionKeySchema = z.enum(SITE_SECTION_KEYS);
const itemTypeSchema = z.enum(["social", "address", "hours", "contact", "text"]);
const optionalUrlSchema = z.preprocess(
  (value) => (String(value ?? "").trim() ? String(value).trim() : null),
  z.string().url().max(1000).nullable(),
);

const sectionSchema = z.object({
  key: sectionKeySchema,
  kicker: z.string().trim().max(160),
  title: z.string().trim().max(220),
  body: z.string().trim().max(3000),
  isVisible: z.boolean(),
});

const itemSchema = z.object({
  sectionKey: sectionKeySchema,
  itemType: itemTypeSchema,
  title: z.string().trim().min(1).max(160),
  body: z.string().trim().max(1000),
  href: optionalUrlSchema,
  sortOrder: z.coerce.number().int().min(-1000).max(1000),
  isVisible: z.boolean(),
});

function refreshSiteAdmin() {
  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/admin/sitio");
}

function siteRedirect(result: "guardado" | "eliminado" | "error" | "enlace-invalido"): never {
  redirect(`/admin/sitio?estado=${result}`);
}

export async function saveSiteAppearanceAction(formData: FormData) {
  await requireAdmin();
  const template = formData.get("template");
  if (!isSiteTemplate(template)) siteRedirect("error");

  const settings: { key: string; label: string; value_text: string; is_public: boolean }[] = [
    { key: ACTIVE_TEMPLATE_KEY, label: "Diseño activo de la portada", value_text: template, is_public: true },
  ];
  for (const id of SITE_TEMPLATE_IDS) {
    const raw = formData.get(templateOrderKey(id));
    if (raw === null) continue;
    const order = readSectionOrder(raw);
    if (order.join(",") !== raw || !isCompleteSectionOrder(order)) siteRedirect("error");
    settings.push({ key: templateOrderKey(id), label: `Orden de portada: ${SITE_TEMPLATES[id].name}`, value_text: order.join(","), is_public: true });
  }

  const { error } = await adminDb.from("pdh_site_settings").upsert(settings, { onConflict: "key" });
  if (error) siteRedirect("error");
  revalidatePath("/", "layout");
  siteRedirect("guardado");
}

export async function saveSinglesAction(formData: FormData) {
  await requireAdmin();
  const input = formData.get("moxfieldUrl");
  if (typeof input !== "string") siteRedirect("enlace-invalido");
  const links = moxfieldLinks(input);
  if (input.trim() && !links) siteRedirect("enlace-invalido");

  const { error } = await adminDb.from("pdh_site_settings").upsert([{
    key: SINGLES_MOXFIELD_KEY,
    label: "Lista de Singles en Moxfield",
    value_text: links?.deck ?? null,
    is_public: true,
  }], { onConflict: "key" });
  if (error) siteRedirect("error");
  revalidatePath("/", "layout");
  siteRedirect("guardado");
}

export async function saveFooterDescriptionAction(formData: FormData) {
  await requireAdmin();
  const description = z.string().trim().max(FOOTER_DESCRIPTION_MAX_LENGTH).safeParse(formData.get("footerDescription"));
  if (!description.success) siteRedirect("error");

  const { error } = await adminDb.from("pdh_site_settings").upsert([{
    key: FOOTER_DESCRIPTION_KEY,
    label: "Descripción del pie de página",
    value_text: description.data,
    is_public: true,
  }], { onConflict: "key" });
  if (error) siteRedirect("error");

  revalidatePath("/", "layout");
  siteRedirect("guardado");
}

export async function saveHeroModeAction(formData: FormData) {
  await requireAdmin();
  const mode = formData.get("heroMode");
  if (!isHeroMode(mode)) siteRedirect("error");

  const { error } = await adminDb.from("pdh_site_settings").upsert([{
    key: HERO_MODE_KEY,
    label: "Modo de fotos de la portada",
    value_text: mode,
    is_public: true,
  }], { onConflict: "key" });
  if (error) siteRedirect("error");

  refreshSiteAdmin();
  siteRedirect("guardado");
}

export async function updateSiteSectionAction(formData: FormData) {
  await requireAdmin();
  const parsed = sectionSchema.safeParse({
    key: formData.get("key"),
    kicker: formData.get("kicker"),
    title: formData.get("title"),
    body: formData.get("body"),
    isVisible: formData.get("isVisible") === "on",
  });
  if (!parsed.success) siteRedirect("error");

  const { key, kicker, title, body, isVisible } = parsed.data;
  const { error } = await adminDb.from("pdh_site_sections").update({
    kicker,
    title,
    body,
    is_visible: key === "hero" ? true : isVisible,
  }).eq("key", key);

  if (error) siteRedirect("error");
  refreshSiteAdmin();
  siteRedirect("guardado");
}

export async function createSiteItemAction(formData: FormData) {
  await requireAdmin();
  const parsed = itemSchema.safeParse({
    sectionKey: formData.get("sectionKey"),
    itemType: formData.get("itemType"),
    title: formData.get("title"),
    body: formData.get("body"),
    href: formData.get("href"),
    sortOrder: formData.get("sortOrder"),
    isVisible: formData.get("isVisible") === "on",
  });
  if (!parsed.success) siteRedirect("error");

  const { sectionKey, itemType, title, body, href, sortOrder, isVisible } = parsed.data;
  const { error } = await adminDb.from("pdh_site_items").insert([{
    section_key: sectionKey,
    item_type: itemType,
    title,
    body,
    href,
    sort_order: sortOrder,
    is_visible: isVisible,
  }]);

  if (error) siteRedirect("error");
  refreshSiteAdmin();
  siteRedirect("guardado");
}

export async function updateSiteItemAction(formData: FormData) {
  await requireAdmin();
  const id = z.string().uuid().safeParse(formData.get("id"));
  const parsed = itemSchema.safeParse({
    sectionKey: formData.get("sectionKey"),
    itemType: formData.get("itemType"),
    title: formData.get("title"),
    body: formData.get("body"),
    href: formData.get("href"),
    sortOrder: formData.get("sortOrder"),
    isVisible: formData.get("isVisible") === "on",
  });
  if (!id.success || !parsed.success) siteRedirect("error");

  const { sectionKey, itemType, title, body, href, sortOrder, isVisible } = parsed.data;
  const { error } = await adminDb.from("pdh_site_items").update({
    section_key: sectionKey,
    item_type: itemType,
    title,
    body,
    href,
    sort_order: sortOrder,
    is_visible: isVisible,
  }).eq("id", id.data);

  if (error) siteRedirect("error");
  refreshSiteAdmin();
  siteRedirect("guardado");
}

export async function deleteSiteItemAction(formData: FormData) {
  await requireAdmin();
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) siteRedirect("error");
  const { error } = await adminDb.from("pdh_site_items").delete().eq("id", id.data);
  if (error) siteRedirect("error");
  refreshSiteAdmin();
  siteRedirect("eliminado");
}

async function selectedImage(formData: FormData) {
  const fileId = formData.get("imagekitFileId");
  if (typeof fileId !== "string" || !fileId) return null;
  try {
    const image = await getImageKitAsset(fileId);
    return { image_url: image.url, image_key: `imagekit:${image.fileId}` };
  } catch { siteRedirect("error"); }
}

export async function uploadSiteMediaAction(formData: FormData) {
  await requireAdmin();
  const sectionKey = sectionKeySchema.safeParse(formData.get("sectionKey"));
  const altText = z.string().trim().max(300).safeParse(formData.get("altText"));
  const caption = z.string().trim().max(180).safeParse(formData.get("caption"));
  const sortOrder = z.coerce.number().int().min(-1000).max(1000).safeParse(formData.get("sortOrder"));
  if (!sectionKey.success || !altText.success || !caption.success || !sortOrder.success) siteRedirect("error");
  const image = await selectedImage(formData);
  if (!image) siteRedirect("error");

  const { error } = await adminDb.from("pdh_site_media").insert([{
    section_key: sectionKey.data,
    ...image,
    alt_text: altText.data,
    caption: caption.data,
    sort_order: sortOrder.data,
    is_visible: true,
  }]);

  if (error) siteRedirect("error");

  refreshSiteAdmin();
  siteRedirect("guardado");
}

export async function updateSiteMediaAction(formData: FormData) {
  await requireAdmin();
  const id = z.string().uuid().safeParse(formData.get("id"));
  const altText = z.string().trim().max(300).safeParse(formData.get("altText"));
  const caption = z.string().trim().max(180).safeParse(formData.get("caption"));
  const sortOrder = z.coerce.number().int().min(-1000).max(1000).safeParse(formData.get("sortOrder"));
  if (!id.success || !altText.success || !caption.success || !sortOrder.success) siteRedirect("error");

  const image = await selectedImage(formData);
  const { error } = await adminDb.from("pdh_site_media").update({
    ...image,
    alt_text: altText.data,
    caption: caption.data,
    sort_order: sortOrder.data,
    is_visible: formData.get("isVisible") === "on",
  }).eq("id", id.data);

  if (error) siteRedirect("error");
  refreshSiteAdmin();
  siteRedirect("guardado");
}

export async function deleteSiteMediaAction(formData: FormData) {
  await requireAdmin();
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) siteRedirect("error");

  const { error } = await adminDb.from("pdh_site_media").delete().eq("id", id.data);
  if (error) siteRedirect("error");

  refreshSiteAdmin();
  siteRedirect("eliminado");
}
