import Image from "next/image";

type RtcBrandMarkProps = {
  className?: string;
  size: 32 | 40;
};

export function RtcBrandMark({ className = "", size }: RtcBrandMarkProps) {
  return (
    <Image
      alt=""
      aria-hidden="true"
      className={className}
      height={size}
      src="/icons/rtc-192.png"
      width={size}
    />
  );
}
