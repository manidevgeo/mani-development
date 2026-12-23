import { Building2, CalendarDays, Clock, Globe, Info, Mail, MapPin, MessageCircle, Phone, Share2, User, type LucideIcon } from "lucide-react";
import type { ContactCardIcon } from "@/lib/contact-cards";

/** The icon at the top of a contact card. */
export const CONTACT_CARD_ICON: Record<ContactCardIcon, LucideIcon> = {
  phone: Phone,
  email: Mail,
  address: MapPin,
  hours: Clock,
  social: Share2,
  message: MessageCircle,
  person: User,
  building: Building2,
  calendar: CalendarDays,
  globe: Globe,
  info: Info,
};
