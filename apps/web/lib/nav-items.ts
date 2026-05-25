import {
  BarChart3,
  Beaker,
  BookOpenText,
  LayoutDashboard,
  Settings,
  Sparkles,
  Upload,
  type LucideIcon,
} from 'lucide-react';

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  description?: string;
};

export const NAV_ITEMS: NavItem[] = [
  {
    href: '/dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
    description: 'KPIs and overview',
  },
  {
    href: '/metrics',
    label: 'Metrics',
    icon: BarChart3,
    description: 'Metric definitions & results',
  },
  {
    href: '/analysis-lab',
    label: 'Analysis Lab',
    icon: Beaker,
    description: 'Methodologies & versions',
  },
  {
    href: '/data-dictionary',
    label: 'Data Dictionary',
    icon: BookOpenText,
    description: 'Column documentation',
  },
  { href: '/uploads', label: 'Uploads', icon: Upload, description: 'Upload CSV / XLSX files' },
  {
    href: '/ai-insights',
    label: 'AI Insights',
    icon: Sparkles,
    description: 'Groq-powered insights',
  },
  { href: '/admin', label: 'Admin', icon: Settings, description: 'Users, jobs, settings' },
];
