"use client"

import { QRCodeSVG } from "qrcode.react"
import { Barcode } from "@/components/barcode"
import type { Member, Settings } from "@/lib/types"

interface MemberCardViewProps {
  member: Member
  settings: Settings | null
}

/**
 * Shared responsive Library Membership Card used in both the preview dialog
 * and the printable /members/card page.
 */
export function MemberCardView({ member, settings }: MemberCardViewProps) {
  const fullName = `${member.firstName} ${member.lastName}`.trim()
  const libraryName = settings?.libraryName || "TTU Library"
  const qrData = JSON.stringify({
    id: member.membershipId,
    name: fullName,
    type: "patron",
    expiry: member.expiryDate,
  })

  const formattedExpiry = new Date(member.expiryDate).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  })

  return (
    <div className="w-full max-w-[660px] mx-auto rounded-2xl overflow-hidden border border-[#E6DEC8] bg-[#FCFBF7] shadow-lg">
      {/* Warm Ivory Header Band */}
      <div className="px-4 py-3 sm:px-6 sm:py-3.5 flex items-center justify-between gap-3 bg-[#F6F1E5] border-b border-[#E6DEC8]">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="relative h-9 w-9 sm:h-11 sm:w-11 flex items-center justify-center shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={settings?.libraryLogo || "/icon.png"}
              alt={libraryName}
              className="h-full w-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <h1 className="text-base sm:text-xl font-bold font-serif text-[#0F2744] leading-tight truncate">
              {libraryName}
            </h1>
            <p className="text-[11px] sm:text-xs text-[#4A627D] font-medium truncate">
              Library Membership Card
            </p>
          </div>
        </div>
        <p className="hidden sm:block text-xs text-[#6B6254] font-medium shrink-0">
          Takoradi Technical University · Member Card
        </p>
      </div>

      {/* Card Body */}
      <div className="p-4 sm:p-6 flex flex-col sm:flex-row sm:items-stretch justify-between gap-4 sm:gap-6 bg-[#FCFBF7]">
        {/* Left Details Column */}
        <div className="flex-1 flex flex-col justify-between min-w-0">
          <div>
            <div className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-[#7A6240]">
              MEMBER
            </div>
            <div className="text-lg sm:text-2xl font-bold font-serif tracking-tight text-[#0F2744] leading-snug break-words mt-0.5 uppercase">
              {fullName}
            </div>

            {member.programme && (
              <div className="mt-3 sm:mt-3.5">
                <div className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-[#7A6240]">
                  PROGRAMME
                </div>
                <div className="text-xs sm:text-sm font-medium text-[#1E293B] leading-snug break-words mt-0.5">
                  {member.programme}
                  {member.currentYear ? ` · Year ${member.currentYear}` : ""}
                </div>
              </div>
            )}
          </div>

          <div className="mt-4 pt-3.5 border-t border-[#EAE2D0]">
            <div className="grid grid-cols-2 sm:flex sm:items-start gap-3 sm:gap-5">
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7A6240]">
                  STUDENT ID
                </div>
                <div className="text-xs sm:text-sm font-bold text-[#0F2744] font-mono mt-0.5 truncate">
                  {member.membershipId}
                </div>
              </div>

              {member.studentIndexNumber && (
                <div className="min-w-0 sm:border-l sm:border-[#EAE2D0] sm:pl-5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7A6240]">
                    INDEX NUMBER
                  </div>
                  <div className="text-xs sm:text-sm font-bold text-[#0F2744] font-mono mt-0.5 truncate">
                    {member.studentIndexNumber}
                  </div>
                </div>
              )}

              <div className="col-span-2 sm:col-span-1 min-w-0 sm:border-l sm:border-[#EAE2D0] sm:pl-5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7A6240]">
                  VALID UNTIL
                </div>
                <div className="text-xs sm:text-sm font-bold text-[#0F2744] mt-0.5">
                  {formattedExpiry}
                </div>
              </div>
            </div>

            <p className="mt-3.5 text-[10px] sm:text-[11px] text-[#6B6254]">
              Welcome to {libraryName} · Reading, Discovery &amp; Community
            </p>
          </div>
        </div>

        {/* Right White QR & Barcode Panel */}
        <div className="bg-white rounded-xl border border-[#E6DEC8] shadow-sm p-3 sm:p-3.5 flex flex-row sm:flex-col items-center justify-around sm:justify-center gap-3 shrink-0 sm:w-[168px]">
          <div className="shrink-0">
            <QRCodeSVG value={qrData} size={104} level="M" includeMargin={false} />
          </div>
          <div className="flex-1 sm:flex-initial flex justify-center min-w-0 max-w-[144px] overflow-hidden">
            <Barcode value={member.membershipId} height={36} moduleWidth={1.15} />
          </div>
        </div>
      </div>
    </div>
  )
}
