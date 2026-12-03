import type { ComponentType, SVGProps } from "react";
import {
  ArrowDown as LucideArrowDown,
  ArrowLeft as LucideArrowLeft,
  ArrowRight as LucideArrowRight,
  ArrowUp as LucideArrowUp,
  BookOpen as LucideBookOpen,
  Calendar as LucideCalendar,
  Check as LucideCheck,
  Copy as LucideCopy,
  Delete as LucideDelete,
  FastForward as LucideFastForward,
  Flag as LucideFlag,
  Info as LucideInfo,
  MessageSquare as LucideMessageSquare,
  Play as LucidePlay,
  RotateCcw as LucideRotateCcw,
  Trophy as LucideTrophy,
  Volume2 as LucideVolume2,
  VolumeX as LucideVolumeX,
  X as LucideX,
  type LucideProps,
} from "lucide-react";
import { color } from "../../brand/tokens";

export type DashPrintVariant = "full" | "reversed" | "dark" | "light";

export interface DashPrintMarkProps extends Omit<SVGProps<SVGSVGElement>, "children"> {
  /** Pixel width/height of the square mark (default: 32). */
  size?: number;
  /** Approved brand color version (BG §4.3). */
  variant?: DashPrintVariant;
  /** Drop trailing speed lines for tiny sizes (auto-enabled at <= 16 px per BG §4.4). */
  compact?: boolean;
  /** Optional accessible title; when omitted and no aria-label is set, mark is aria-hidden. */
  title?: string;
}

export interface CustomIconProps extends Omit<SVGProps<SVGSVGElement>, "children"> {
  /** Pixel width/height (default: 24). */
  size?: number;
  /** Stroke width in 24x24 viewBox units (default: 2.5 per BG §10.1). */
  strokeWidth?: number;
  /** Optional accessible title; when omitted and no aria-label is set, icon is aria-hidden. */
  title?: string;
}

export type ChromeIconProps = LucideProps;

const DASH_PRINT_PALETTE: Record<
  DashPrintVariant,
  { readonly fill: string; readonly stroke: string; readonly speedStroke: string }
> = {
  full: {
    fill: color.escape500,
    stroke: color.canopy900,
    speedStroke: color.canopy900,
  },
  reversed: {
    fill: color.escape500,
    stroke: color.canopy900,
    speedStroke: color.sand50,
  },
  dark: {
    fill: color.canopy900,
    stroke: color.canopy900,
    speedStroke: color.canopy900,
  },
  light: {
    fill: color.sand50,
    stroke: color.sand50,
    speedStroke: color.sand50,
  },
};

const TOE_PATH =
  "M -7 0 C -7 -3.5 -3 -5 1 -4.2 C 5.2 -3.4 8 -1.8 8 0 C 8 1.8 5.2 3.4 1 4.2 C -3 5 -7 3.5 -7 0 Z";

const HEEL_PATH =
  "M 23 32 C 23 26.5 28.5 21 35 21 C 39 21 41 25.5 41 32 C 41 38.5 39 43 35 43 C 28.5 43 23 37.5 23 32 Z";

function resolveAriaProps(
  title: string | undefined,
  ariaLabel: string | undefined,
  ariaLabelledBy: string | undefined,
  ariaHidden: SVGProps<SVGSVGElement>["aria-hidden"],
): Pick<SVGProps<SVGSVGElement>, "aria-hidden" | "role"> {
  if (ariaHidden !== undefined) {
    return { "aria-hidden": ariaHidden };
  }
  if (title || ariaLabel || ariaLabelledBy) {
    return { role: "img" };
  }
  return { "aria-hidden": true };
}

/**
 * The Dash Print brand mark (BG §4.2–4.4).
 * Matches assets/brand/dd_logo_mark.svg exactly.
 */
export function DashPrintMark({
  size = 32,
  variant = "full",
  compact,
  title,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  "aria-hidden": ariaHidden,
  ...rest
}: DashPrintMarkProps) {
  const isCompact = compact ?? size <= 16;
  const palette = DASH_PRINT_PALETTE[variant];
  const ariaProps = resolveAriaProps(title, ariaLabel, ariaLabelledBy, ariaHidden);

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={isCompact ? "18 8 46 48" : "0 0 64 64"}
      width={size}
      height={size}
      fill="none"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      {...ariaProps}
      {...rest}
    >
      {title ? <title>{title}</title> : null}
      {!isCompact ? (
        <g stroke={palette.speedStroke} strokeWidth={2.5} strokeLinecap="round">
          <line x1={4} y1={22} x2={19} y2={22} />
          <line x1={8.5} y1={32} x2={19} y2={32} />
          <line x1={13} y1={42} x2={19} y2={42} />
        </g>
      ) : null}
      <g
        fill={palette.fill}
        stroke={palette.stroke}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={HEEL_PATH} />
        <path transform="translate(48.5 17.5) rotate(-28)" d={TOE_PATH} />
        <path transform="translate(52 32)" d={TOE_PATH} />
        <path transform="translate(48.5 46.5) rotate(28)" d={TOE_PATH} />
      </g>
    </svg>
  );
}

/**
 * Custom Hide icon: fern leaf + closed eye (BG §10.2).
 * Matches assets/icons/dd_icon_hide.svg.
 */
export function HideIcon({
  size = 24,
  strokeWidth = 2.5,
  title,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  "aria-hidden": ariaHidden,
  ...rest
}: CustomIconProps) {
  const ariaProps = resolveAriaProps(title, ariaLabel, ariaLabelledBy, ariaHidden);
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      {...ariaProps}
      {...rest}
    >
      {title ? <title>{title}</title> : null}
      <path d="M 4 11 C 5 5.5 11.5 3.5 19.5 4.5 C 18 9.5 13 11.5 7 11" />
      <path d="M 4.5 15.5 C 7.5 19 16.5 19 19.5 15.5" />
      <path d="M 7.5 17.5 L 6.5 20" />
      <path d="M 12 18.2 L 12 20.5" />
      <path d="M 16.5 17.5 L 17.5 20" />
    </svg>
  );
}

/**
 * Custom Bite Mark icon: rounded C bite mark with tooth notches for the "Eaten here" heatmap toggle (BG §10.2).
 * Matches assets/icons/dd_icon_bite_mark.svg.
 */
export function BiteMarkIcon({
  size = 24,
  strokeWidth = 2.5,
  title,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  "aria-hidden": ariaHidden,
  ...rest
}: CustomIconProps) {
  const ariaProps = resolveAriaProps(title, ariaLabel, ariaLabelledBy, ariaHidden);
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      {...ariaProps}
      {...rest}
    >
      {title ? <title>{title}</title> : null}
      <path d="M 18.5 5.5 C 15.5 3.2 11 4.2 9.5 7.5 C 4.5 9.2 4.5 14.8 9.5 16.5 C 11 19.8 15.5 20.8 18.5 18.5" />
      <path d="M 15.5 9.2 L 17.5 10" />
      <path d="M 15.5 14.8 L 17.5 14" />
    </svg>
  );
}

/**
 * Custom Footprint Trail icon: three small three-toed prints for the streak badge (BG §10.2).
 * Matches assets/icons/dd_icon_footprint_trail.svg.
 */
export function FootprintTrailIcon({
  size = 24,
  strokeWidth = 2.5,
  title,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  "aria-hidden": ariaHidden,
  ...rest
}: CustomIconProps) {
  const ariaProps = resolveAriaProps(title, ariaLabel, ariaLabelledBy, ariaHidden);
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      {...ariaProps}
      {...rest}
    >
      {title ? <title>{title}</title> : null}
      <path d="M 4.5 19.5 L 4.2 16.2 M 4.5 19.5 L 7.2 16.8 M 4.5 19.5 L 7.8 19.8" />
      <path d="M 11.5 14 L 11.2 10.7 M 11.5 14 L 14.2 11.3 M 11.5 14 L 14.8 14.3" />
      <path d="M 16.2 7.2 L 15.9 3.9 M 16.2 7.2 L 18.9 4.5 M 16.2 7.2 L 19.5 7.5" />
    </svg>
  );
}

function wrapLucideIcon(
  Icon: ComponentType<LucideProps>,
  displayName: string,
): ComponentType<ChromeIconProps> {
  function WrappedIcon({
    size = 24,
    strokeWidth = 2.5,
    "aria-label": ariaLabel,
    "aria-labelledby": ariaLabelledBy,
    "aria-hidden": ariaHidden,
    ...rest
  }: ChromeIconProps) {
    const decorativeHidden =
      ariaHidden !== undefined
        ? ariaHidden
        : ariaLabel || ariaLabelledBy
          ? undefined
          : true;

    return (
      <Icon
        size={size}
        strokeWidth={strokeWidth}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-hidden={decorativeHidden}
        {...rest}
      />
    );
  }
  WrappedIcon.displayName = displayName;
  return WrappedIcon;
}

export const ArrowUp = wrapLucideIcon(LucideArrowUp, "ArrowUp");
export const BookOpen = wrapLucideIcon(LucideBookOpen, "BookOpen");
export const ArrowDown = wrapLucideIcon(LucideArrowDown, "ArrowDown");
export const ArrowLeft = wrapLucideIcon(LucideArrowLeft, "ArrowLeft");
export const ArrowRight = wrapLucideIcon(LucideArrowRight, "ArrowRight");
export const Play = wrapLucideIcon(LucidePlay, "Play");
export const RotateCcw = wrapLucideIcon(LucideRotateCcw, "RotateCcw");
export const FastForward = wrapLucideIcon(LucideFastForward, "FastForward");
export const X = wrapLucideIcon(LucideX, "X");
export const Trophy = wrapLucideIcon(LucideTrophy, "Trophy");
export const MessageSquare = wrapLucideIcon(LucideMessageSquare, "MessageSquare");
export const Calendar = wrapLucideIcon(LucideCalendar, "Calendar");
export const Volume2 = wrapLucideIcon(LucideVolume2, "Volume2");
export const VolumeX = wrapLucideIcon(LucideVolumeX, "VolumeX");
export const Info = wrapLucideIcon(LucideInfo, "Info");
export const Copy = wrapLucideIcon(LucideCopy, "Copy");
export const Delete = wrapLucideIcon(LucideDelete, "Delete");
export const Check = wrapLucideIcon(LucideCheck, "Check");
export const Flag = wrapLucideIcon(LucideFlag, "Flag");
