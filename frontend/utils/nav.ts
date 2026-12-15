export type NavIconName = "documents" | "chat" | "settings" | "team";

export type NavItem = {
  href: string;
  label: string;
  icon: NavIconName;
  permission?: "accessTeam" | "accessChat" | "accessDocuments" | "accessSettings";
};

export type NavGroup = {
  title: string;
  items: NavItem[];
};

export const NAV_GROUPS: NavGroup[] = [
  {
    title: "Main menu",
    items: [
      {
        href: "/documents",
        label: "Document Management",
        icon: "documents",
      },
      { href: "/chat", label: "AI Chat", icon: "chat" },
    ],
  },
  {
    title: "Administration",
    items: [
      {
        href: "/team",
        label: "User Management",
        icon: "team",
        permission: "accessTeam",
      },
      {
        href: "/settings",
        label: "Settings",
        icon: "settings",
        permission: "accessSettings",
      },
    ],
  },
];
