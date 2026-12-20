import { cn } from '@/lib/utils';
import { Slot } from '@rn-primitives/slot';
import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Text as RNText, type Role } from 'react-native';

// Weights are separate font families in React Native: use font-heading*, font-body* classes, never font-bold.
const textVariants = cva(cn('text-foreground font-body text-base', Platform.select({ web: 'select-text' })), {
  variants: {
    variant: {
      default: '',
      h1: 'font-heading-bold text-3xl tracking-tight',
      h2: 'font-heading text-2xl tracking-tight',
      h3: 'font-heading text-xl',
      h4: 'font-heading text-lg',
      p: 'leading-6',
      lead: 'text-muted-foreground text-lg',
      large: 'font-body-semibold text-lg',
      small: 'font-body-medium text-sm',
      muted: 'text-muted-foreground text-sm',
      label: 'font-body-semibold text-xs uppercase tracking-wide text-muted-foreground',
    },
  },
  defaultVariants: { variant: 'default' },
});

type TextVariantProps = VariantProps<typeof textVariants>;
type TextVariant = NonNullable<TextVariantProps['variant']>;

const ROLE: Partial<Record<TextVariant, Role>> = { h1: 'heading', h2: 'heading', h3: 'heading', h4: 'heading' };
const ARIA_LEVEL: Partial<Record<TextVariant, string>> = { h1: '1', h2: '2', h3: '3', h4: '4' };

const TextClassContext = React.createContext<string | undefined>(undefined);

// Sinhala and Tamil text gets the matching Noto family, no letter-spacing or uppercase, and taller lines so glyphs
// aren't clipped. Class names are written out in full so Tailwind generates them.
const SCRIPT_FONTS = {
  si: { regular: 'font-si', medium: 'font-si-medium', bold: 'font-si-bold' },
  ta: { regular: 'font-ta', medium: 'font-ta-medium', bold: 'font-ta-bold' },
} as const;
const LINE_HEIGHT: Record<string, number> = { xs: 20, sm: 24, base: 28, lg: 30, xl: 34, '2xl': 40, '3xl': 48, '4xl': 56 };

function textOf(children: React.ReactNode): string | null {
  if (typeof children === 'string' || typeof children === 'number') return String(children);
  if (Array.isArray(children) && children.every((c) => typeof c === 'string' || typeof c === 'number')) return children.join('');
  return null;
}

function scriptOf(text: string | null, lang: string): 'si' | 'ta' | null {
  if (text === null) return lang === 'si' || lang === 'ta' ? lang : null;
  if (/[\u0D80-\u0DFF]/.test(text)) return 'si';
  if (/[\u0B80-\u0BFF]/.test(text)) return 'ta';
  return null;
}

function scriptClasses(className: string, script: 'si' | 'ta') {
  const fonts = SCRIPT_FONTS[script];
  const weight = /\bfont-(heading|body-semibold)/.test(className) ? 'bold' : /\bfont-body-medium\b/.test(className) ? 'medium' : 'regular';
  const size = className.match(/\btext-(xs|sm|base|lg|xl|2xl|3xl|4xl)\b/g)?.pop()?.slice(5) ?? 'base';
  const cleaned = className.replace(/(^|\s)(font-(heading|body)[\w-]*|tracking-\S+|uppercase|leading-\S+)(?=\s|$)/g, ' ');
  return { className: cn(cleaned, fonts[weight]), lineHeight: LINE_HEIGHT[size] };
}

function Text({
  className,
  asChild = false,
  variant = 'default',
  style,
  ...props
}: React.ComponentProps<typeof RNText> &
  React.RefAttributes<typeof RNText> &
  TextVariantProps & { asChild?: boolean }) {
  const textClass = React.useContext(TextClassContext);
  const { i18n } = useTranslation();
  const Component = asChild ? Slot : RNText;
  let classes = cn(textVariants({ variant }), textClass, className);
  let scriptStyle;
  const script = scriptOf(textOf(props.children), i18n.language);
  if (script) {
    const s = scriptClasses(classes, script);
    classes = s.className;
    scriptStyle = { lineHeight: s.lineHeight };
  }
  return (
    <Component
      className={classes}
      // A style array on every render makes NativeWind on web keep the previous classes (labels kept old colours).
      style={scriptStyle ? [scriptStyle, style] : style}
      role={variant ? ROLE[variant] : undefined}
      aria-level={variant ? ARIA_LEVEL[variant] : undefined}
      {...props}
    />
  );
}

export { Text, TextClassContext };
