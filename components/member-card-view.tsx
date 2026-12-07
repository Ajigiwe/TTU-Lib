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
  const fullName = `${member.firstName} ${member.lastName}`
  const qrData = JSON.stringify({
    id: member.membershipId,
    name: fullName,
    type: "patron",
    expiry: member.expiryDate,
  })

  return (
    <div className="w-full max-w-[640px] mx-auto rounded-xl overflow-hidden border border-primary/20 shadow-lg bg-white">
      <div className="h-1.5 sm:h-2 bg-gradient-to-r from-primary to-[#facc15]" />

      <div className="px-4 py-2.5 sm:px-6 sm:py-4 flex items-center gap-3 bg-gradient-to-r from-primary/5 to-yellow-50 border-b border-primary/10">
        <div className="relative h-9 w-9 sm:h-11 sm:w-11 flex items-center justify-center rounded-lg overflow-hidden ring-2 ring-primary/20 bg-white shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={settings?.libraryLogo || "/icon.jpeg"}
            alt="Library Logo"
            className="h-full w-full object-cover"
          />
        </div>
        <div className="min-w-0">
          <h1 className="text-base sm:text-lg font-bold text-primary truncate">
            {settings?.libraryName || "TTU Library"}
          </h1>
          <p className="text-[11px] sm:text-xs text-primary/60 font-medium">Library Membership Card</p>
        </div>
      </div>

      <div className="p-4 sm:p-6 flex flex-col sm:flex-row gap-4 sm:gap-6 bg-white">
        <div className="flex-1 grid grid-cols-2 sm:grid-cols-1 gap-3 sm:gap-3.5 min-w-0">
          <div className="col-span-2 sm:col-span-1 pl-2.5 border-l-2 border-primary">
            <div className="text-[10px] sm:text-xs text-primary/50 uppercase tracking-wider font-semibold">NAME</div>
            <div className="text-sm sm:text-lg font-bold text-gray-900 leading-tight break-words">{fullName}</div>
          </div>
          <div className="pl-2.5 border-l-2 border-[#facc15] min-w-0">
            <div className="text-[10px] sm:text-xs text-primary/50 uppercase tracking-wider font-semibold">ID</div>
            <div className="text-sm sm:text-lg font-bold text-gray-900 font-mono truncate">{member.membershipId}</div>
            {member.studentIndexNumber && (
              <div className="text-[11px] text-gray-500 font-mono truncate">{member.studentIndexNumber}</div>
            )}
          </div>
          <div className="pl-2.5 border-l-2 border-primary min-w-0">
            <div className="text-[10px] sm:text-xs text-primary/50 uppercase tracking-wider font-semibold">
              VALID UNTIL
            </div>
            <div className="text-sm sm:text-lg font-bold text-gray-900">
              {new Date(member.expiryDate).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
              })}
            </div>
          </div>
          {member.programme && (
            <div className="col-span-2 sm:col-span-1 pl-2.5 border-l-2 border-primary min-w-0">
              <div className="text-[10px] sm:text-xs text-primary/50 uppercase tracking-wider font-semibold">
                PROGRAMME
              </div>
              <div className="text-xs sm:text-sm font-semibold text-gray-900 break-words">
                {member.programme}
                {member.currentYear ? ` · Year ${member.currentYear}` : ""}
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-row sm:flex-col items-center justify-between sm:justify-center gap-3 pt-3 sm:pt-0 border-t sm:border-t-0 border-gray-100 shrink-0">
          <div className="bg-gradient-to-br from-primary/5 to-yellow-50 p-2 sm:p-2.5 rounded-xl ring-1 ring-primary/10 shrink-0">
            <QRCodeSVG value={qrData} size={88} level="M" includeMargin={false} />
          </div>
          <div className="flex-1 sm:flex-initial flex justify-center min-w-0 max-w-[180px]">
            <Barcode value={member.membershipId} height={46} moduleWidth={1.3} />
          </div>
        </div>
      </div>
    </div>
  )
}
