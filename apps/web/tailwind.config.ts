import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        serif: ["var(--font-serif)", "Georgia", "serif"]
      },
      colors: {
        canvas: "var(--bg-canvas)",
        surface: "var(--bg-surface)",
        subtle: "var(--bg-subtle)",
        spine: "var(--bg-spine)",
        "spine-ink": "var(--text-spine)",
        "spine-muted": "var(--text-spine-muted)",
        marker: "var(--marker)",
        "border-subtle": "var(--border-subtle)",
        "border-strong": "var(--border-strong)",
        primary: "var(--text-primary)",
        muted: "var(--text-muted)",
        accent: {
          DEFAULT: "var(--accent)",
          hover: "var(--accent-hover)",
          soft: "var(--accent-soft)",
          contrast: "var(--accent-contrast)"
        },
        focus: "var(--ring-focus)",
        conflict: {
          DEFAULT: "var(--state-conflict)",
          bg: "var(--state-conflict-bg)",
          border: "var(--state-conflict-border)"
        },
        success: {
          DEFAULT: "var(--state-success)",
          bg: "var(--state-success-bg)",
          border: "var(--state-success-border)"
        },
        state: {
          conflict: "var(--state-conflict)",
          "conflict-bg": "var(--state-conflict-bg)",
          "conflict-border": "var(--state-conflict-border)",
          success: "var(--state-success)",
          "success-bg": "var(--state-success-bg)",
          "success-border": "var(--state-success-border)"
        }
      },
      borderColor: {
        DEFAULT: "var(--border-subtle)",
        subtle: "var(--border-subtle)",
        strong: "var(--border-strong)"
      },
      ringColor: {
        focus: "var(--ring-focus)"
      }
    }
  },
  plugins: []
};

export default config;
