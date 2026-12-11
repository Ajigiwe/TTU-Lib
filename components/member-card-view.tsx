"use client"

import { QRCodeSVG } from "qrcode.react"
import { Barcode } from "@/components/barcode"
import { getMembershipExpiry, parseStudentIndexInfo } from "@/lib/utils/library-utils"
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
  const indexInfo = parseStudentIndexInfo(member.studentIndexNumber ?? "")
  const effectiveExpiry = indexInfo?.graduationYear
    ? getMembershipExpiry(member.joinDate, member.studentIndexNumber)
    : member.expiryDate
  const qrData = JSON.stringify({
    id: member.membershipId,
    name: fullName,
    type: "patron",
    expiry: effectiveExpiry,
  })

  const formattedExpiry = new Date(effectiveExpiry).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  })

  return (
    <div className="w-full max-w-[660px] mx-auto rounded-2xl overflow-hidden border border-blue-200 bg-white shadow-lg">
      {/* TTU Logo Colors Accent Bar */}
      <div className="h-1.5 w-full bg-gradient-to-r from-[#0B3B8C] via-[#FACC15] to-[#C81E1E]" />

      {/* Blue & Gold Tinted Header Band */}
      <div className="px-4 py-3 sm:px-6 sm:py-3.5 flex items-center justify-between gap-3 bg-gradient-to-r from-blue-50 via-white to-amber-50/80 border-b border-blue-100">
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
            <h1 className="text-base sm:text-xl font-bold font-serif text-[#0B3B8C] leading-tight truncate">
              {libraryName}
            </h1>
            <p className="text-[11px] sm:text-xs text-[#1E40AF]/75 font-medium truncate">
              Library Membership Card
            </p>
          </div>
        </div>
        <p className="hidden sm:block text-xs text-[#1E3A8A]/70 font-medium shrink-0">
          Takoradi Technical University · Member Card
        </p>
      </div>

      {/* Card Body */}
      <div className="p-4 sm:p-6 flex flex-col sm:flex-row sm:items-stretch justify-between gap-4 sm:gap-6 bg-white">
        {/* Left Details Column */}
        <div className="flex-1 flex flex-col justify-between min-w-0">
          <div>
            <div className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-[#1D4ED8]">
              MEMBER
            </div>
            <div className="text-lg sm:text-2xl font-bold font-serif tracking-tight text-[#0B2249] leading-snug break-words mt-0.5 uppercase">
              {fullName}
            </div>

            {member.programme && (
              <div className="mt-3 sm:mt-3.5">
                <div className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-[#B45309]">
                  PROGRAMME
                </div>
                <div className="text-xs sm:text-sm font-medium text-slate-800 leading-snug break-words mt-0.5">
                  {member.programme}
                  {member.currentYear ? ` · Year ${member.currentYear}` : ""}
                </div>
              </div>
            )}
          </div>

          <div className="mt-4 pt-3.5 border-t border-blue-100">
            <div className="grid grid-cols-2 sm:flex sm:items-start gap-3 sm:gap-5">
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#1D4ED8]">
                  STUDENT ID
                </div>
                <div className="text-xs sm:text-sm font-bold text-[#0B2249] font-mono mt-0.5 truncate">
                  {member.membershipId}
                </div>
              </div>

              {member.studentIndexNumber && (
                <div className="min-w-0 sm:border-l sm:border-blue-100 sm:pl-5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#B45309]">
                    INDEX NUMBER
                  </div>
                  <div className="text-xs sm:text-sm font-bold text-[#0B2249] font-mono mt-0.5 truncate">
                    {member.studentIndexNumber}
                  </div>
                </div>
              )}

              <div className="col-span-2 sm:col-span-1 min-w-0 sm:border-l sm:border-blue-100 sm:pl-5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#1D4ED8]">
                  VALID UNTIL
                </div>
                <div className="text-xs sm:text-sm font-bold text-[#0B2249] mt-0.5">
                  {formattedExpiry}
                </div>
              </div>
            </div>

            <p className="mt-3.5 text-[10px] sm:text-[11px] text-slate-500">
              Welcome to {libraryName} · Reading, Discovery &amp; Community
            </p>
          </div>
        </div>

        {/* Right White QR & Barcode Panel */}
        <div className="bg-gradient-to-b from-blue-50/40 to-amber-50/30 rounded-xl border border-blue-200/80 shadow-sm p-3 sm:p-3.5 flex flex-row sm:flex-col items-center justify-around sm:justify-center gap-3 shrink-0 sm:w-[168px]">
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
