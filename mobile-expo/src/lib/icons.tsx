/**
 * Icônes — `lucide-react-native` **uniquement** (règle 3 du DESIGN.md : un seul
 * set, épaisseur 1.75, jamais d'emoji en guise d'icône).
 *
 * Le registre est centralisé pour que `routes.ts` (métadonnées) reste pur
 * data (pas de JSX) et pour éviter les imports sauvages d'icônes dans les écrans.
 */
import {
  AlertTriangle, Archive, Award, BadgeDollarSign, Ban, BarChart3, Bell, BookOpen,
  Briefcase, Building2, CalendarCheck, CalendarDays, ClipboardList, Copy, CreditCard,
  Crown, Database, DollarSign, Download, Edit3, Eye, FileText, Filter, GraduationCap,
  Hash, Heart, HeartPulse, HelpCircle, IdCard, Image as ImageIcon, Info, Landmark,
  LayoutDashboard, LifeBuoy, ListChecks, Lock, LogOut, Mail, Megaphone, MessageCircle,
  MessageSquare, Palette, PenTool, Phone, Plus, QrCode, RefreshCw, RotateCcw, Save,
  School, ScrollText, Search, Send, Settings, Shield, ShieldCheck, SlidersHorizontal,
  Star, Stethoscope, Trash2, TrendingUp, Upload, User, UserCircle, UserPlus, Users,
  UsersRound, Wallet, X, type LucideIcon,
} from 'lucide-react-native';

export const ICONS: Record<string, LucideIcon> = {
  AlertTriangle, Archive, Award, BadgeDollarSign, Ban, BarChart3, Bell, BookOpen,
  Briefcase, Building2, CalendarCheck, CalendarDays, ClipboardList, Copy, CreditCard,
  Crown, Database, DollarSign, Download, Edit3, Eye, FileText, Filter, GraduationCap,
  Hash, Heart, HeartPulse, HelpCircle, IdCard, ImageIcon, Info, Landmark,
  LayoutDashboard, LifeBuoy, ListChecks, Lock, LogOut, Mail, Megaphone, MessageCircle,
  MessageSquare, Palette, PenTool, Phone, Plus, QrCode, RefreshCw, RotateCcw, Save,
  School, ScrollText, Search, Send, Settings, Shield, ShieldCheck, SlidersHorizontal,
  Star, Stethoscope, Trash2, TrendingUp, Upload, User, UserCircle, UserPlus, Users,
  UsersRound, Wallet, X,
};

export function icon(name: string | undefined): LucideIcon {
  return (name && ICONS[name]) || Info;
}
