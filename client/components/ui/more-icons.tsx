"use client";

import type { ComponentType, ReactNode, SVGProps } from "react";
import {
  Accessibility, AirVent, AlarmClock, AlarmSmoke, Anvil, Armchair, ArrowUpRight, AtSign, Axe, BadgeCheck, Bath, BatteryCharging, BedDouble, Bell, Bike, Blocks, Bolt,
  BookOpen, Bot, Boxes, BriefcaseBusiness, Brush, Bus, Cable, Calculator, CalendarCheck, Car, Castle, Cctv, ChartPie, CheckCheck, ChevronRight, Church, CircleArrowRight,
  CircleCheck, CirclePlay, CirclePlus, CircleQuestionMark, CircleUser, ClipboardCheck, ClipboardList, CloudRain, Clover, Coffee, Cog, Coins, Compass, Construction,
  Container, CookingPot, Cpu, CreditCard, Crown, Cuboid, DoorClosed, DraftingCompass, Drill, Droplets, Dumbbell, Earth, Eye, Factory, Fan, FileCheck, FileText, Files,
  Fingerprint, FireExtinguisher, Flag, Flower2, FolderOpen, Forklift, Frame, Gavel, Gem, HardHat, Headset, Heater, Hospital, Hotel, Hourglass, HouseHeart, HousePlug,
  HousePlus, HouseWifi, IdCard, Image as ImageIcon, Infinity as InfinityIcon, KeySquare, Lamp, LampCeiling, LampFloor, Landmark, Laptop, LayoutDashboard,
  LayoutGrid, Link, LockKeyhole, MailOpen, Map as MapIcon, MapPinCheck, MapPinHouse, MapPinned, Maximize, Medal, MessageCircleMore, MessageSquareText, MessagesSquare,
  Monitor, Moon, Mountain, MountainSnow, MoveRight, Navigation, Nut, Package, PaintBucket, Paintbrush, Palette, Pencil, PencilRuler, Percent, PhoneCall, Pickaxe,
  PiggyBank, Plane, PlugZap, QrCode, Receipt, Recycle, Refrigerator, Rocket, Rotate3d, Route, Router, Scale, School, ScrollText, Search, Send, ShieldCheck, ShieldHalf,
  Ship, ShoppingCart, Shovel, ShowerHead, Signature, Signpost, Siren, SlidersHorizontal, Smartphone, Smile, Snowflake, Sparkles, Sprout, SquareCheck, SquareParking,
  Stamp, Store, Sunrise, SwatchBook, Target, Tent, Thermometer, ThumbsUp, Timer, Toilet, Toolbox, Tractor, TrafficCone, TreeDeciduous, TreePalm, Trees, TrendingUp,
  TriangleRight, Trophy, Tv, Umbrella, UserCheck, UsersRound, Utensils, Video, Wallet, Warehouse, WashingMachine, Waves, WavesLadder, Weight, Wheat, Wifi, Wind, Zap,
} from "lucide-react";

/**
 * The rest of the icon library, in a file of its own: LibraryIcon.tsx loads it only on a page that
 * shows one of these (and in the edit page's list), so other visitors never download them.
 */
const MORE = {
  houseplus: HousePlus, househeart: HouseHeart, housewifi: HouseWifi, houseplug: HousePlug, warehouse: Warehouse, factory: Factory, store: Store, hotel: Hotel,
  hospital: Hospital, school: School, bank: Landmark, castle: Castle, church: Church, tent: Tent, hardhat: HardHat, toolbox: Toolbox, drill: Drill, shovel: Shovel,
  pickaxe: Pickaxe, axe: Axe, anvil: Anvil, nut: Nut, bolt: Bolt, blocks: Blocks, barrier: Construction, cone: TrafficCone, forklift: Forklift, tractor: Tractor,
  container: Container, box: Package, boxes: Boxes, weight: Weight, compasses: DraftingCompass, pencilruler: PencilRuler, pencil: Pencil, paintbrush: Paintbrush,
  brush: Brush, bucket: PaintBucket, palette: Palette, swatches: SwatchBook, plan: LayoutDashboard, grid: LayoutGrid, frame: Frame, cube: Cuboid, rotate: Rotate3d,
  area: Maximize, triangle: TriangleRight, map: MapIcon, mappinned: MapPinned, pinhouse: MapPinHouse, pincheck: MapPinCheck, compass: Compass,
  navigation: Navigation, route: Route, signpost: Signpost, flag: Flag, mountain: Mountain, snowmountain: MountainSnow, trees: Trees, roundtree: TreeDeciduous,
  palm: TreePalm, sprout: Sprout, flower: Flower2, clover: Clover, wheat: Wheat, recycle: Recycle, earth: Earth, doorclosed: DoorClosed, armchair: Armchair,
  bed: BedDouble, bath: Bath, shower: ShowerHead, toilet: Toilet, lamp: Lamp, floorlamp: LampFloor, ceilinglamp: LampCeiling, kitchen: CookingPot, fridge: Refrigerator,
  washer: WashingMachine, tv: Tv, pool: WavesLadder, gym: Dumbbell, dining: Utensils, coffee: Coffee, droplets: Droplets, waves: Waves, rain: CloudRain,
  umbrella: Umbrella, charge: PlugZap, lightning: Zap, cable: Cable, battery: BatteryCharging, heater: Heater, thermometer: Thermometer, snowflake: Snowflake,
  aircon: AirVent, fan: Fan, wind: Wind, sunrise: Sunrise, moon: Moon, cog: Cog, settings: SlidersHorizontal, shieldcheck: ShieldCheck, shieldhalf: ShieldHalf,
  keyhole: LockKeyhole, keycard: KeySquare, cctv: Cctv, eye: Eye, fingerprint: Fingerprint, siren: Siren, smoke: AlarmSmoke, extinguisher: FireExtinguisher, wifi: Wifi,
  router: Router, smartphone: Smartphone, laptop: Laptop, monitor: Monitor, chip: Cpu, robot: Bot, video: Video, picture: ImageIcon, file: FileText,
  filecheck: FileCheck, files: Files, folder: FolderOpen, clipboard: ClipboardList, checklist: ClipboardCheck, contract: ScrollText, signature: Signature, stamp: Stamp,
  law: Scale, gavel: Gavel, book: BookOpen, briefcase: BriefcaseBusiness, piechart: ChartPie, growth: TrendingUp, target: Target, calculator: Calculator,
  percent: Percent, coins: Coins, wallet: Wallet, card: CreditCard, savings: PiggyBank, receipt: Receipt, cart: ShoppingCart, rocket: Rocket, usercheck: UserCheck,
  usercircle: CircleUser, group: UsersRound, support: Headset, idcard: IdCard, smile: Smile, thumbsup: ThumbsUp, medal: Medal, trophy: Trophy, badge: BadgeCheck,
  crown: Crown, diamond: Gem, sparkles: Sparkles, phonecall: PhoneCall, mailopen: MailOpen, at: AtSign, send: Send, messagesquare: MessageSquareText,
  chat: MessagesSquare, typing: MessageCircleMore, bell: Bell, link: Link, qr: QrCode, alarmclock: AlarmClock, timer: Timer, hourglass: Hourglass,
  calendarcheck: CalendarCheck, checkcircle: CircleCheck, checksquare: SquareCheck, doublecheck: CheckCheck, pluscircle: CirclePlus, arrowup: ArrowUpRight,
  arrowcircle: CircleArrowRight, arrowlong: MoveRight, chevron: ChevronRight, question: CircleQuestionMark, search: Search, play: CirclePlay, infinity: InfinityIcon,
  car: Car, bus: Bus, bike: Bike, plane: Plane, ship: Ship, parking: SquareParking, accessible: Accessibility,
} satisfies Record<string, ComponentType<SVGProps<SVGSVGElement>>>;

export type MoreIconName = keyof typeof MORE;

/** `otherwise`: drawn for a name this version of the website doesn't know. */
export default function MoreIcon({ name, otherwise, ...props }: SVGProps<SVGSVGElement> & { name: string; otherwise: ReactNode }) {
  if (!Object.hasOwn(MORE, name)) return otherwise;
  const Icon: ComponentType<SVGProps<SVGSVGElement>> = MORE[name as MoreIconName];
  return <Icon aria-hidden {...props} />;
}
