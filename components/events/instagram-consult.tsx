import { InstagramMessageButton } from "@/components/instagram-message-button";
import { dayLabel, eventTime } from "@/lib/events/calendar";

export function InstagramConsult({ title, date, startsAt }: { title: string; date: string; startsAt: string }) {
  const message = `Hola, quisiera consultar por ${title} del ${dayLabel(date)} a las ${eventTime(startsAt)}.`;
  return <InstagramMessageButton message={message} label="Consultar por Instagram" />;
}
