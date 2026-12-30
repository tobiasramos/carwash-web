"use client";

import type { SVGProps } from "react";

interface VehicleIconProps extends Omit<SVGProps<SVGSVGElement>, "type"> {
  type?: string | null;
}

export function VehicleIcon({
  type,
  className = "h-6 w-6",
  ...props
}: VehicleIconProps) {
  const baseProps: SVGProps<SVGSVGElement> = {
    viewBox: "0 0 32 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.75,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
    className,
    ...props,
  };

  switch (type) {
    case "MOTO_LOW":
      return (
        <svg {...baseProps}>
          <circle cx="8" cy="17" r="3.5" />
          <circle cx="24" cy="17" r="3.5" />
          <path d="M11.5 17h6l2.5-6h-5.5l-2 3.5H10" />
          <path d="M18.5 8h2.5l3 9" />
          <path d="M10.5 11.5h4" />
        </svg>
      );

    case "MOTO_HIGH":
      return (
        <svg {...baseProps}>
          <circle cx="7.5" cy="17" r="4" />
          <circle cx="24.5" cy="17" r="4" />
          <path d="M11.5 17h5l4-7.5h-5.5l-4 3-2.5 1" />
          <path d="M17.5 6.5h3.5l3.5 10.5" />
          <path d="M13 13.5l3 3.5" />
          <path d="M21 10.5l3.5 1" />
        </svg>
      );

    case "CAR_HATCH":
      return (
        <svg {...baseProps}>
          <circle cx="9.5" cy="17.5" r="2.75" />
          <circle cx="22.5" cy="17.5" r="2.75" />
          <path d="M4.5 17.5h2.25M12.25 17.5h7.5M25.25 17.5H27.5v-4l-3.5-1.5-3.25-4.5H10.5l-4 5.5v4.5z" />
          <path d="M8.5 12h15" />
          <path d="M15 7.5V12" />
        </svg>
      );

    case "CAR_SEDAN":
      return (
        <svg {...baseProps}>
          <circle cx="9" cy="17.5" r="2.75" />
          <circle cx="23" cy="17.5" r="2.75" />
          <path d="M3.5 17.5h2.75M11.75 17.5h8.5M25.75 17.5h2.75v-3.5l-4-1.5-3.5-4.75H10.75l-3.5 4.75-3.75 1.25v3.75z" />
          <path d="M7.5 12.25h17" />
          <path d="M15.75 7.75v4.5" />
        </svg>
      );

    case "CAR_SUV":
      return (
        <svg {...baseProps}>
          <circle cx="9" cy="17.5" r="3" />
          <circle cx="23" cy="17.5" r="3" />
          <path d="M3.5 17.5H6M12 17.5h8M26 17.5h2.5V12l-2.5-1-2.25-5H8.5L5.25 11 3.5 12v5.5z" />
          <path d="M6.25 11h19.5" />
          <path d="M13 6v5M19 6v5" />
          <path d="M10.5 4.25h9" />
        </svg>
      );

    case "HEAVY":
      return (
        <svg {...baseProps}>
          <circle cx="8" cy="18" r="2.75" />
          <circle cx="19" cy="18" r="2.75" />
          <circle cx="25.5" cy="18" r="2.25" />
          <path d="M3 18h2.25M10.75 18h5.5M21.75 18h1.5M27.75 18H29v-5.5l-2.5-5H21V18" />
          <path d="M3 18V6.5h15.5V18" />
          <path d="M21 12.5h7.25" />
        </svg>
      );

    default:
      return (
        <svg {...baseProps}>
          <circle cx="9" cy="17.5" r="2.75" />
          <circle cx="23" cy="17.5" r="2.75" />
          <path d="M3.5 17.5h2.75M11.75 17.5h8.5M25.75 17.5h2.75v-3.5l-4-1.5-3.5-4.75H10.75l-3.5 4.75-3.75 1.25v3.75z" />
          <path d="M7.5 12.25h17" />
        </svg>
      );
  }
}
