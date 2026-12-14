import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: [
    "variant",
    ["&:where(.dark, .dark *)", "&:where([data-theme='dark'], [data-theme='dark'] *)"],
  ],
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        display: ["'Bricolage Grotesque'", "'Trebuchet MS'", "sans-serif"],
        sans: ["'Source Sans 3'", "system-ui", "sans-serif"],
      },
      fontSize: {
        xs: "var(--text-xs)",
        sm: "var(--text-sm)",
        base: "var(--text-base)",
        lg: "var(--text-lg)",
        xl: "var(--text-xl)",
        "2xl": "var(--text-2xl)",
        "3xl": "var(--text-3xl)",
      },
      maxWidth: {
        page: "1120px",
        chat: "720px",
      },
      borderRadius: {
        control: "var(--radius-control)",
        card: "var(--radius-card)",
        pill: "var(--radius-pill)",
      },
      boxShadow: {
        overlay: "var(--shadow-overlay)",
      },
      colors: {
        bg: "var(--bg)",
        surface: "var(--surface)",
        "surface-sunken": "var(--surface-sunken)",
        text: "var(--text)",
        muted: "var(--text-muted)",
        border: "var(--border)",
        "border-strong": "var(--border-strong)",
        primary: {
          DEFAULT: "var(--primary)",
          hover: "var(--primary-hover)",
          fg: "var(--on-primary)",
        },
        "on-primary": "var(--on-primary)",
        accent: "var(--accent)",
        focus: "var(--focus)",
        covered: {
          DEFAULT: "var(--covered)",
          bg: "var(--covered-bg)",
        },
        expiring: {
          DEFAULT: "var(--expiring)",
          bg: "var(--expiring-bg)",
        },
        expired: {
          DEFAULT: "var(--expired)",
          bg: "var(--expired-bg)",
        },
      },
    },
  },
  plugins: [],
};

export default config;
