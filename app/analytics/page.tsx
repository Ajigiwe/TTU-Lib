"use client"

import { useMemo, useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart"
import { ProtectedRoute } from "@/components/protected-route"
import { StaffNavDrawer } from "@/components/staff-nav-drawer"
import { db, transactionService, visitorService } from "@/lib/database"
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid } from "recharts"
import { Button } from "@/components/ui/button"
import { ArrowLeft } from "lucide-react"
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select"
import { jsPDF } from "jspdf"
import autoTable from "jspdf-autotable"
import Image from "next/image"
import Link from "next/link"

function formatMonthKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
}

function getLastNMonths(n: number) {
  const out: { key: string; label: string; date: Date }[] = []
  const now = new Date()
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    const key = formatMonthKey(d)
    const label = d.toLocaleString(undefined, { month: "short", year: "2-digit" })
    out.push({ key, label, date: d })
  }
  return out
}

function KPIPageContent() {
  const [selectedMonth, setSelectedMonth] = useState<string>(formatMonthKey(new Date()))
  const [barMetric, setBarMetric] = useState<"registrations" | "renewals" | "borrows" | "visitors">("registrations")
  const [pieMetric, setPieMetric] = useState<"registrations" | "renewals" | "borrows" | "visitors">("registrations")
  const monthOptions = useMemo(() => getLastNMonths(24), [])
  const normalizedSelected = useMemo(() => {
    const keys = new Set(monthOptions.map((b) => b.key))
    if (keys.has(selectedMonth)) return selectedMonth
    return monthOptions[monthOptions.length - 1]?.key
  }, [monthOptions, selectedMonth])

  // Monthly KPIs
  const registrations = useMemo(() => {
    const members = db.getAllMembers()
    return members.filter((m) => formatMonthKey(new Date(m.joinDate)) === normalizedSelected).length
  }, [normalizedSelected])

  const booksBorrowed = useMemo(() => {
    const tx = transactionService.getAll()
    return tx.filter((t: any) => t.type === "borrow" && formatMonthKey(new Date(t.borrowDate)) === normalizedSelected).length
  }, [normalizedSelected])

  const renewals = useMemo(() => {
    const tx = transactionService.getAll()
    return tx.filter((t: any) => t.type === "renew" && formatMonthKey(new Date(t.borrowDate)) === normalizedSelected).length
  }, [normalizedSelected])

  const newBooks = useMemo(() => {
    const books = db.getAllBooks() as any[]
    return books.filter((b) => b.addedDate && formatMonthKey(new Date(b.addedDate)) === normalizedSelected && !!b.isNew)
      .length
  }, [normalizedSelected])

  const visitors = useMemo(() => {
    const v = visitorService.getAll()
    return v.filter((it) => formatMonthKey(new Date(it.visitDate)) === normalizedSelected).length
  }, [normalizedSelected])

  // Details for export
  const details = useMemo(() => {
    const members = db.getAllMembers()
    const membersById = new Map(members.map((m: any) => [m.id, m]))
    const tx = transactionService.getAll()
    const books = db.getAllBooks() as any[]
    const booksById = new Map(books.map((b: any) => [b.id, b]))
    const v = visitorService.getAll()

    const monthMembers = members
      .filter((m) => formatMonthKey(new Date(m.joinDate)) === normalizedSelected)
      .map((m) => ({ id: m.id, membershipId: m.membershipId, firstName: m.firstName, lastName: m.lastName, gender: m.gender, joinDate: m.joinDate }))

    const monthExpiredMembers = members
      .filter((m) => formatMonthKey(new Date(m.expiryDate)) === normalizedSelected)
      .map((m) => ({ id: m.id, membershipId: m.membershipId, firstName: m.firstName, lastName: m.lastName, gender: m.gender, expiryDate: m.expiryDate }))

    const monthBorrows = tx
      .filter((t: any) => t.type === "borrow" && formatMonthKey(new Date(t.borrowDate)) === normalizedSelected)
      .map((t: any) => {
        const member = membersById.get(t.memberId)
        const book = booksById.get(t.bookId)
        return {
          id: t.id,
          memberId: t.memberId,
          memberName: member ? `${member.firstName} ${member.lastName}` : "Unknown",
          memberGender: member?.gender ?? "Unspecified",
          memberPhone: member?.phone ?? "",
          memberEmail: member?.email ?? "",
          membershipId: member?.membershipId ?? "",
          bookId: t.bookId,
          bookTitle: book?.title ?? "Unknown",
          bookCategory: book?.category ?? "",
          bookCallNumber: book?.lcCallNumber ?? "",
          borrowDate: t.borrowDate,
          dueDate: t.dueDate,
          returnDate: t.returnDate,
          status: t.status,
        }
      })

    const overdueTransactions = tx
      .filter((t: any) => t.status === "overdue" || (t.type === "borrow" && !t.returnDate && new Date(t.dueDate) < new Date()))
      .map((t: any) => {
        const member = membersById.get(t.memberId)
        const book = booksById.get(t.bookId)
        const daysPastDue = Math.floor((new Date().getTime() - new Date(t.dueDate).getTime()) / (1000 * 60 * 60 * 24))
        return {
          id: t.id,
          memberId: t.memberId,
          memberName: member ? `${member.firstName} ${member.lastName}` : "Unknown",
          memberPhone: member?.phone ?? "",
          memberEmail: member?.email ?? "",
          membershipId: member?.membershipId ?? "",
          bookId: t.bookId,
          bookTitle: book?.title ?? "Unknown",
          bookCategory: book?.category ?? "",
          bookCallNumber: book?.lcCallNumber ?? "",
          borrowDate: t.borrowDate,
          dueDate: t.dueDate,
          daysPastDue: daysPastDue,
          status: t.status,
        }
      })

    const monthRenewals = tx
      .filter((t: any) => t.type === "renew" && formatMonthKey(new Date(t.borrowDate)) === normalizedSelected)
      .map((t: any) => ({ id: t.id, memberId: t.memberId, memberGender: membersById.get(t.memberId)?.gender ?? "Unspecified", date: t.borrowDate }))

    const monthNewBooks = books
      .filter((b) => b.addedDate && formatMonthKey(new Date(b.addedDate)) === normalizedSelected && !!b.isNew)
      .map((b) => ({ id: b.id, isbn: b.isbn, title: b.title, addedDate: b.addedDate }))

    const monthVisitors = v
      .filter((it) => formatMonthKey(new Date(it.visitDate)) === normalizedSelected)
      .map((it) => ({ id: it.id, name: it.name, contact: it.contact, visitDate: it.visitDate, gender: it.gender, memberId: it.memberId }))

    return { month: normalizedSelected, registrations: monthMembers, expiredMembers: monthExpiredMembers, borrows: monthBorrows, renewals: monthRenewals, newBooks: monthNewBooks, visitors: monthVisitors, overdueBooks: overdueTransactions }
  }, [normalizedSelected])

  // Gender distribution for selected metric in selected month
  const genderPieData = useMemo(() => {
    // Green theme palette
    const palette = {
      Male: "#2E7D32", // green 800
      Female: "#43A047", // green 600
      Other: "#66BB6A", // green 400
      Unspecified: "#A5D6A7", // green 200
    } as const

    const members = db.getAllMembers()
    const membersById = new Map(members.map((m: any) => [m.id, m]))
    const tx = transactionService.getAll()
    const v = visitorService.getAll()

    let items: Array<{ gender: string }>
    switch (pieMetric) {
      case "registrations":
        items = members
          .filter((m: any) => formatMonthKey(new Date(m.joinDate)) === normalizedSelected)
          .map((m: any) => ({ gender: (m.gender as any) || "Unspecified" }))
        break
      case "renewals": {
        const monthTx = tx.filter((t: any) => t.type === "renew" && formatMonthKey(new Date(t.borrowDate)) === normalizedSelected)
        items = monthTx
          .map((t: any) => membersById.get(t.memberId))
          .filter(Boolean)
          .map((m: any) => ({ gender: (m.gender as any) || "Unspecified" }))
        break
      }
      case "borrows": {
        const monthTx = tx.filter((t: any) => t.type === "borrow" && formatMonthKey(new Date(t.borrowDate)) === normalizedSelected)
        items = monthTx
          .map((t: any) => membersById.get(t.memberId))
          .filter(Boolean)
          .map((m: any) => ({ gender: (m.gender as any) || "Unspecified" }))
        break
      }
      case "visitors":
        items = v
          .filter((it: any) => formatMonthKey(new Date(it.visitDate)) === normalizedSelected)
          .map((it: any) => ({ gender: (it.gender as any) || "Unspecified" }))
        break
      default:
        items = []
    }

    const counts = {
      Male: 0,
      Female: 0,
      Other: 0,
      Unspecified: 0,
    }
    items.forEach((i) => {
      const g = (i.gender as any) || "Unspecified"
      if (g in counts) (counts as any)[g]++
      else (counts as any).Unspecified++
    })

    const data = [
      { name: "Male", value: counts.Male, fill: palette.Male },
      { name: "Female", value: counts.Female, fill: palette.Female },
      { name: "Other", value: counts.Other, fill: palette.Other },
      { name: "Unspecified", value: counts.Unspecified, fill: palette.Unspecified },
    ]
    return data
  }, [normalizedSelected, pieMetric])

  // Build monthly series for bar chart (last 12 months)
  const monthlySeries = useMemo(() => {
    const months = getLastNMonths(12)
    const members = db.getAllMembers()
    const tx = transactionService.getAll()
    const v = visitorService.getAll()
    return months.map((m) => {
      const monthVisitors = v.filter((it: any) => formatMonthKey(new Date(it.visitDate)) === m.key)
      const vg = { Male: 0, Female: 0, Other: 0, Unspecified: 0 } as Record<string, number>
      monthVisitors.forEach((it: any) => {
        const g = (it.gender as any) || "Unspecified"
        if (g in vg) vg[g]++
        else vg.Unspecified++
      })
      return {
        key: m.key,
        label: m.label,
        registrations: members.filter((mm) => formatMonthKey(new Date(mm.joinDate)) === m.key).length,
        renewals: tx.filter((t: any) => t.type === "renew" && formatMonthKey(new Date(t.borrowDate)) === m.key).length,
        borrows: tx.filter((t: any) => t.type === "borrow" && formatMonthKey(new Date(t.borrowDate)) === m.key).length,
        visitors: monthVisitors.length,
        visitorsMale: vg.Male,
        visitorsFemale: vg.Female,
        visitorsOther: vg.Other,
        visitorsUnspecified: vg.Unspecified,
      }
    })
  }, [])

  const monthLabel = monthOptions.find((b) => b.key === normalizedSelected)?.label

  // Export helpers
  const triggerDownload = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }

  const exportSummaryCSV = () => {
    // Gender breakdowns for selected month
    const regGenders = { Male: 0, Female: 0, Other: 0, Unspecified: 0 }
    details.registrations.forEach((m: any) => { (regGenders as any)[m.gender ?? "Unspecified"]++ })

    const borrowGenders = { Male: 0, Female: 0, Other: 0, Unspecified: 0 }
    details.borrows.forEach((t: any) => { (borrowGenders as any)[t.memberGender ?? "Unspecified"]++ })

    const renewalGenders = { Male: 0, Female: 0, Other: 0, Unspecified: 0 }
    details.renewals.forEach((t: any) => { (renewalGenders as any)[t.memberGender ?? "Unspecified"]++ })

    const visitorGenders = { Male: 0, Female: 0, Other: 0 }
    details.visitors.forEach((v: any) => { (visitorGenders as any)[v.gender ?? "Other"]++ })

    const header = [
      "Month",
      "Registrations",
      "BooksBorrowed",
      "Renewals",
      "NewBooks",
      "Visitors",
      // registrations gender
      "RegMale",
      "RegFemale",
      "RegOther",
      "RegUnspecified",
      // borrows gender
      "BorMale",
      "BorFemale",
      "BorOther",
      "BorUnspecified",
      // renewals gender
      "RenMale",
      "RenFemale",
      "RenOther",
      "RenUnspecified",
      // visitors gender
      "VisMale",
      "VisFemale",
      "VisOther",
    ]

    const row = [
      normalizedSelected,
      String(registrations),
      String(booksBorrowed),
      String(renewals),
      String(newBooks),
      String(visitors),
      // registrations gender
      String(regGenders.Male),
      String(regGenders.Female),
      String(regGenders.Other),
      String(regGenders.Unspecified),
      // borrows gender
      String(borrowGenders.Male),
      String(borrowGenders.Female),
      String(borrowGenders.Other),
      String(borrowGenders.Unspecified),
      // renewals gender
      String(renewalGenders.Male),
      String(renewalGenders.Female),
      String(renewalGenders.Other),
      String(renewalGenders.Unspecified),
      // visitors gender
      String(visitorGenders.Male),
      String(visitorGenders.Female),
      String(visitorGenders.Other),
    ]

    const rows = [header, row]
    const csv = rows.map((r) => r.map((v) => `"${String(v).replaceAll("\"", "\"\"")}"`).join(",")).join("\n")
    triggerDownload(`kpi-summary-${normalizedSelected}.csv`, csv, "text/csv;charset=utf-8;")
  }

  const exportNewMembersNamesCSV = () => {
    const rows = [["MembershipId", "FirstName", "LastName", "Gender", "JoinDate"]]
    details.registrations.forEach((m: any) => {
      rows.push([m.membershipId, m.firstName, m.lastName, m.gender, m.joinDate])
    })
    const csv = rows.map((r) => r.map((v) => `"${String(v ?? "").replaceAll("\"", "\"\"")}"`).join(",")).join("\n")
    triggerDownload(`new-members-${normalizedSelected}.csv`, csv, "text/csv;charset=utf-8;")
  }

  // Compiled Monthly Report (CSV with section headers)
  const exportCompiledReportCSV = () => {
    const rows: string[][] = []
    const addBlank = () => rows.push([""])
    const addHeader = (title: string) => rows.push([`=== ${title} ===`])

    const monthLabelFull = monthLabel ?? normalizedSelected

    // Title
    rows.push(["Compiled Monthly Report", monthLabelFull])
    addBlank()

    // New Patrons — Summary by Gender
    addHeader("New Patrons — Summary by Gender")
    const newMemGender = { Male: 0, Female: 0, Other: 0, Unspecified: 0 } as Record<string, number>
    details.registrations.forEach((m: any) => { newMemGender[m.gender ?? "Unspecified"] = (newMemGender[m.gender ?? "Unspecified"] ?? 0) + 1 })
    rows.push(["Total", String(details.registrations.length)])
    rows.push(["Male", String(newMemGender.Male)])
    rows.push(["Female", String(newMemGender.Female)])
    rows.push(["Other", String(newMemGender.Other)])
    rows.push(["Unspecified", String(newMemGender.Unspecified)])
    addBlank()

    // New Patrons — List (names only)
    addHeader("New Patrons — List")
    rows.push(["FirstName", "LastName", "Gender", "JoinDate"])
    details.registrations.forEach((m: any) => rows.push([m.firstName, m.lastName, m.gender ?? "Unspecified", m.joinDate]))
    addBlank()

    // Expired Patrons — Total and List (names only)
    addHeader("Expired Patrons")
    rows.push(["TotalExpired", String(details.expiredMembers.length)])
    rows.push(["MembershipId", "FirstName", "LastName", "Gender", "ExpiryDate"])
    details.expiredMembers.forEach((m: any) => rows.push([m.membershipId, m.firstName, m.lastName, m.gender ?? "Unspecified", m.expiryDate]))
    addBlank()

    // Patronship Renewals — Total
    addHeader("Patronship Renewals")
    rows.push(["TotalRenewals", String(details.renewals.length)])
    addBlank()

    // Visitors — Summary by Gender
    addHeader("Visitors — Summary by Gender")
    const visGender = { Male: 0, Female: 0, Other: 0, Unspecified: 0 } as Record<string, number>
    details.visitors.forEach((v: any) => { const g = (v.gender as any) || "Unspecified"; visGender[g] = (visGender[g] ?? 0) + 1 })
    rows.push(["Total", String(details.visitors.length)])
    rows.push(["Male", String(visGender.Male)])
    rows.push(["Female", String(visGender.Female)])
    rows.push(["Other", String(visGender.Other)])
    rows.push(["Unspecified", String(visGender.Unspecified)])
    addBlank()

    // New Books — List (title only)
    addHeader("New Books Added")
    rows.push(["Title", "AddedDate"])
    details.newBooks.forEach((b: any) => rows.push([b.title, b.addedDate]))
    addBlank()

    // Overdue Books — Critical Information
    addHeader("Overdue Books")
    rows.push(["TotalOverdue", String(details.overdueBooks.length)])
    rows.push(["MembershipID", "MemberName", "Phone", "Email", "BookTitle", "Category", "LCCallNumber", "BorrowDate", "DueDate", "DaysPastDue"])
    details.overdueBooks.forEach((t: any) => rows.push([
      t.membershipId,
      t.memberName,
      t.memberPhone,
      t.memberEmail,
      t.bookTitle,
      t.bookCategory ?? "",
      t.bookCallNumber ?? "",
      t.borrowDate,
      t.dueDate,
      String(t.daysPastDue),
    ]))
    addBlank()

    // Books Borrowed — Enhanced with Contact Details and LC Call Numbers
    addHeader("Books Borrowed")
    rows.push(["TotalBorrowed", String(details.borrows.length)])
    rows.push(["MembershipID", "MemberName", "Phone", "Email", "BookTitle", "Category", "LCCallNumber", "BorrowDate", "DueDate", "Returned?"])
    details.borrows.forEach((t: any) => rows.push([
      t.membershipId,
      t.memberName,
      t.memberPhone,
      t.memberEmail,
      t.bookTitle,
      t.bookCategory ?? "",
      t.bookCallNumber ?? "",
      t.borrowDate,
      t.dueDate,
      t.status === "returned" ? "Yes" : "No",
    ]))
    addBlank()

    // Current Month Visitors — Enhanced Details
    addHeader("Current Month Visitors")
    rows.push(["TotalVisitors", String(details.visitors.length)])
    rows.push(["Name", "Contact", "Gender", "VisitDate", "LinkedMemberID"])
    details.visitors.forEach((v: any) => rows.push([
      v.name,
      v.contact ?? "",
      v.gender ?? "Unspecified",
      v.visitDate,
      v.memberId ?? "Not Linked",
    ]))

    const csv = rows.map((r) => r.map((v) => `"${String(v ?? "").replaceAll("\"", "\"\"")}"`).join(",")).join("\n")
    triggerDownload(`compiled-report-${normalizedSelected}.csv`, csv, "text/csv;charset=utf-8;")
  }

  // Compiled Monthly Report (PDF)
  const exportCompiledReportPDF = () => {
    const doc = new jsPDF({ unit: "pt" })
    const title = "Compiled Monthly Report"
    const monthLabelFull = monthLabel ?? normalizedSelected

    // Theme: blue accents
    const themeBlue: [number, number, number] = [37, 99, 235] // blue 600
    const themeGreen: [number, number, number] = [22, 163, 74] // green 600
    let y = 48
    doc.setFontSize(16)
    doc.text(`${title} — ${monthLabelFull}`, 40, y)
    y += 24

    // Helper to add section title
    const section = (label: string) => {
      y += 16
      doc.setFontSize(13)
      doc.text(label, 40, y)
      y += 12
    }

    // New Patrons — Summary by Gender
    section("New Patrons — Summary by Gender")
    const newMemGender = { Male: 0, Female: 0, Other: 0, Unspecified: 0 } as Record<string, number>
    details.registrations.forEach((m: any) => { const g = m.gender ?? "Unspecified"; newMemGender[g] = (newMemGender[g] ?? 0) + 1 })
    autoTable(doc, {
      startY: y,
      head: [["Total", "Male", "Female", "Other", "Unspecified"]],
      body: [[
        String(details.registrations.length),
        String(newMemGender.Male),
        String(newMemGender.Female),
        String(newMemGender.Other),
        String(newMemGender.Unspecified),
      ]],
      styles: { fontSize: 9, cellPadding: 6 },
      headStyles: { fillColor: themeBlue as any, textColor: 255 },
      margin: { left: 40, right: 40 },
    })
    y = ((doc as any).lastAutoTable?.finalY || y) + 12

    // New Patrons — List
    section("New Patrons — List")
    autoTable(doc, {
      startY: y,
      head: [["First Name", "Last Name", "Gender", "Join Date"]],
      body: details.registrations.map((m: any) => [m.firstName, m.lastName, m.gender ?? "Unspecified", m.joinDate]),
      styles: { fontSize: 9, cellPadding: 6 },
      headStyles: { fillColor: themeBlue as any, textColor: 255 },
      margin: { left: 40, right: 40 },
    })
    y = ((doc as any).lastAutoTable?.finalY || y) + 12

    // Expired Patrons — Total and List
    section("Expired Patrons")
    autoTable(doc, {
      startY: y,
      head: [["Total Expired"]],
      body: [[String(details.expiredMembers.length)]],
      styles: { fontSize: 9, cellPadding: 6 },
      headStyles: { fillColor: themeBlue as any, textColor: 255 },
      margin: { left: 40, right: 40 },
    })
    y = ((doc as any).lastAutoTable?.finalY || y) + 6
    autoTable(doc, {
      startY: y + 6,
      head: [["First Name", "Last Name", "Gender", "Expiry Date"]],
      body: details.expiredMembers.map((m: any) => [m.firstName, m.lastName, m.gender ?? "Unspecified", m.expiryDate]),
      styles: { fontSize: 9, cellPadding: 6 },
      headStyles: { fillColor: themeBlue as any, textColor: 255 },
      margin: { left: 40, right: 40 },
    })
    y = ((doc as any).lastAutoTable?.finalY || y) + 12

    // Patronship Renewals — Total
    section("Patronship Renewals")
    autoTable(doc, {
      startY: y,
      head: [["Total Renewals"]],
      body: [[String(details.renewals.length)]],
      styles: { fontSize: 9, cellPadding: 6 },
      headStyles: { fillColor: themeBlue as any, textColor: 255 },
      margin: { left: 40, right: 40 },
    })
    y = ((doc as any).lastAutoTable?.finalY || y) + 12

    // Visitors — Summary by Gender
    section("Visitors — Summary by Gender")
    const visGender = { Male: 0, Female: 0, Other: 0, Unspecified: 0 } as Record<string, number>
    details.visitors.forEach((v: any) => { const g = (v.gender as any) || "Unspecified"; visGender[g] = (visGender[g] ?? 0) + 1 })
    autoTable(doc, {
      startY: y,
      head: [["Total", "Male", "Female", "Other", "Unspecified"]],
      body: [[
        String(details.visitors.length),
        String(visGender.Male),
        String(visGender.Female),
        String(visGender.Other),
        String(visGender.Unspecified),
      ]],
      styles: { fontSize: 9, cellPadding: 6 },
      headStyles: { fillColor: themeGreen as any, textColor: 255 },
      margin: { left: 40, right: 40 },
    })
    y = ((doc as any).lastAutoTable?.finalY || y) + 12

    // New Books — List
    section("New Books Added")
    autoTable(doc, {
      startY: y,
      head: [["Title", "Added Date"]],
      body: details.newBooks.map((b: any) => [b.title, b.addedDate]),
      styles: { fontSize: 9, cellPadding: 6 },
      headStyles: { fillColor: themeGreen as any, textColor: 255 },
      margin: { left: 40, right: 40 },
    })
    y = ((doc as any).lastAutoTable?.finalY || y) + 12

    // Overdue Books — Critical Section
    section("Overdue Books")
    autoTable(doc, {
      startY: y,
      head: [["Total Overdue"]],
      body: [[String(details.overdueBooks.length)]],
      styles: { fontSize: 9, cellPadding: 6 },
      headStyles: { fillColor: [220, 53, 69] as any, textColor: 255 }, // Red for overdue
      margin: { left: 40, right: 40 },
    })
    y = ((doc as any).lastAutoTable?.finalY || y) + 6
    
    if (details.overdueBooks.length > 0) {
      autoTable(doc, {
        startY: y + 6,
        head: [["Member ID", "Name", "Phone", "Book Title", "Category", "LC Call No.", "Due Date", "Days Past Due"]],
        body: details.overdueBooks.map((t: any) => [
          t.membershipId,
          t.memberName,
          t.memberPhone,
          t.bookTitle,
          t.bookCategory ?? "",
          t.bookCallNumber ?? "",
          t.dueDate,
          String(t.daysPastDue),
        ]),
        styles: { fontSize: 8, cellPadding: 4 },
        headStyles: { fillColor: [220, 53, 69] as any, textColor: 255 },
        margin: { left: 40, right: 40 },
      })
      y = ((doc as any).lastAutoTable?.finalY || y) + 12
    }

    // Books Borrowed — Enhanced with Contact Details
    section("Books Borrowed")
    autoTable(doc, {
      startY: y,
      head: [["Member ID", "Name", "Phone", "Book Title", "Category", "LC Call No.", "Borrow Date", "Due Date", "Returned?"]],
      body: details.borrows.map((t: any) => [
        t.membershipId,
        t.memberName,
        t.memberPhone,
        t.bookTitle,
        t.bookCategory ?? "",
        t.bookCallNumber ?? "",
        t.borrowDate,
        t.dueDate,
        t.status === "returned" ? "Yes" : "No",
      ]),
      styles: { fontSize: 8, cellPadding: 4 },
      headStyles: { fillColor: themeGreen as any, textColor: 255 },
      margin: { left: 40, right: 40 },
    })
    y = ((doc as any).lastAutoTable?.finalY || y) + 12

    // Current Month Visitors — Enhanced Details
    section("Current Month Visitors")
    autoTable(doc, {
      startY: y,
      head: [["Total Visitors"]],
      body: [[String(details.visitors.length)]],
      styles: { fontSize: 9, cellPadding: 6 },
      headStyles: { fillColor: themeGreen as any, textColor: 255 },
      margin: { left: 40, right: 40 },
    })
    y = ((doc as any).lastAutoTable?.finalY || y) + 6
    
    if (details.visitors.length > 0) {
      autoTable(doc, {
        startY: y + 6,
        head: [["Name", "Contact", "Gender", "Visit Date", "Linked Member"]],
        body: details.visitors.map((v: any) => [
          v.name,
          v.contact ?? "",
          v.gender ?? "Unspecified",
          v.visitDate,
          v.memberId ?? "Not Linked",
        ]),
        styles: { fontSize: 8, cellPadding: 4 },
        headStyles: { fillColor: themeGreen as any, textColor: 255 },
        margin: { left: 40, right: 40 },
      })
    }

    doc.save(`compiled-report-${normalizedSelected}.pdf`)
  }

  return (
    <div className="min-h-screen bg-background overflow-x-hidden">
      <header className="border-b bg-card sticky top-0 z-30 safe-header-top">
        <div className="container mx-auto px-4 py-3 lg:py-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <StaffNavDrawer />
              <div className="hidden md:flex items-center gap-3 shrink-0">
                <Image src="/icon.jpeg" alt="TTU Library" width={32} height={32} className="h-8 w-8 rounded" />
                <div>
                  <h1 className="text-xl font-bold text-foreground">TTU Library</h1>
                  <p className="text-sm text-muted-foreground">Library Management System</p>
                </div>
                <div className="mx-2 h-6 w-px bg-border"></div>
              </div>
              <Link href="/" className="shrink-0">
                <Button variant="ghost" size="sm" className="px-2 sm:px-3">
                  <ArrowLeft className="h-4 w-4 sm:mr-2" />
                  <span className="hidden sm:inline">Back</span>
                </Button>
              </Link>
              <div className="min-w-0">
                <h1 className="text-base sm:text-xl font-bold text-foreground truncate">KPI Dashboard</h1>
                <p className="text-xs sm:text-sm text-muted-foreground truncate">{monthLabel}</p>
              </div>
            </div>
            <input
              type="month"
              className="border rounded-md px-2.5 py-1.5 text-xs sm:text-sm bg-background text-foreground shrink-0 max-w-[145px] sm:max-w-none"
              value={normalizedSelected}
              onChange={(e) => setSelectedMonth(e.target.value)}
              aria-label="Select month"
            />
          </div>
        </div>
      </header>

      <div className="container mx-auto px-4 py-4 sm:py-6 grid grid-cols-1 gap-4 sm:gap-6">
        {/* Export Actions Toolbar */}
        <div className="grid grid-cols-2 lg:flex lg:flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            className="border-green-600 text-green-700 hover:bg-green-50 text-xs sm:text-sm h-9 px-2.5 sm:px-3 truncate"
            onClick={exportSummaryCSV}
          >
            Summary (CSV)
          </Button>
          <Button
            variant="default"
            size="sm"
            className="bg-green-600 hover:bg-green-700 text-white text-xs sm:text-sm h-9 px-2.5 sm:px-3 truncate"
            onClick={exportNewMembersNamesCSV}
          >
            New Patrons (CSV)
          </Button>
          <Button
            variant="default"
            size="sm"
            className="bg-green-600 hover:bg-green-700 text-white text-xs sm:text-sm h-9 px-2.5 sm:px-3 truncate"
            onClick={exportCompiledReportCSV}
          >
            Compiled (CSV)
          </Button>
          <Button
            variant="default"
            size="sm"
            className="bg-green-600 hover:bg-green-700 text-white text-xs sm:text-sm h-9 px-2.5 sm:px-3 truncate"
            onClick={exportCompiledReportPDF}
          >
            Compiled (PDF)
          </Button>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-4">
          <Card className="py-3 gap-1 sm:py-6 sm:gap-6 min-w-0">
            <CardHeader className="px-3 sm:px-6 pb-1 sm:pb-2">
              <CardTitle className="text-xs sm:text-base">Registrations</CardTitle>
              <CardDescription className="text-[11px] sm:text-xs">New members in {monthLabel}</CardDescription>
            </CardHeader>
            <CardContent className="px-3 sm:px-6">
              <div className="text-2xl sm:text-4xl font-bold">{registrations}</div>
            </CardContent>
          </Card>
          <Card className="py-3 gap-1 sm:py-6 sm:gap-6 min-w-0">
            <CardHeader className="px-3 sm:px-6 pb-1 sm:pb-2">
              <CardTitle className="text-xs sm:text-base">Books Borrowed</CardTitle>
              <CardDescription className="text-[11px] sm:text-xs">Borrows in {monthLabel}</CardDescription>
            </CardHeader>
            <CardContent className="px-3 sm:px-6">
              <div className="text-2xl sm:text-4xl font-bold">{booksBorrowed}</div>
            </CardContent>
          </Card>
          <Card className="py-3 gap-1 sm:py-6 sm:gap-6 min-w-0">
            <CardHeader className="px-3 sm:px-6 pb-1 sm:pb-2">
              <CardTitle className="text-xs sm:text-base">Renewals</CardTitle>
              <CardDescription className="text-[11px] sm:text-xs">Renewals in {monthLabel}</CardDescription>
            </CardHeader>
            <CardContent className="px-3 sm:px-6">
              <div className="text-2xl sm:text-4xl font-bold">{renewals}</div>
            </CardContent>
          </Card>
          <Card className="py-3 gap-1 sm:py-6 sm:gap-6 min-w-0">
            <CardHeader className="px-3 sm:px-6 pb-1 sm:pb-2">
              <CardTitle className="text-xs sm:text-base">New Books</CardTitle>
              <CardDescription className="text-[11px] sm:text-xs">Added in {monthLabel}</CardDescription>
            </CardHeader>
            <CardContent className="px-3 sm:px-6">
              <div className="text-2xl sm:text-4xl font-bold">{newBooks}</div>
            </CardContent>
          </Card>
          <Card className="py-3 gap-1 sm:py-6 sm:gap-6 col-span-2 sm:col-span-1 min-w-0">
            <CardHeader className="px-3 sm:px-6 pb-1 sm:pb-2">
              <CardTitle className="text-xs sm:text-base">Visitors</CardTitle>
              <CardDescription className="text-[11px] sm:text-xs">Total visitors in {monthLabel}</CardDescription>
            </CardHeader>
            <CardContent className="px-3 sm:px-6">
              <div className="text-2xl sm:text-4xl font-bold">{visitors}</div>
            </CardContent>
          </Card>
        </div>

        {/* Monthly Trends Bar Chart */}
        <Card className="min-w-0 overflow-hidden">
          <CardHeader className="px-4 sm:px-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base sm:text-lg">Monthly Trends (Last 12 months)</CardTitle>
                <CardDescription>Registrations, Renewals, Borrows, and Visitors</CardDescription>
              </div>
              <div className="w-full sm:w-[200px]">
                <Select value={barMetric} onValueChange={(v) => setBarMetric(v as any)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select metric" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="registrations">Registrations</SelectItem>
                    <SelectItem value="renewals">Renewals</SelectItem>
                    <SelectItem value="borrows">Borrows</SelectItem>
                    <SelectItem value="visitors">Visitors</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardHeader>
          <CardContent className="px-2 sm:px-6">
            <ChartContainer config={{} as any} className="w-full aspect-auto h-64 sm:h-80">
              {barMetric !== 'visitors' ? (
                <BarChart data={monthlySeries} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eee" />
                  <XAxis dataKey="label" tick={{ fill: 'currentColor', fontSize: 11 }} />
                  <YAxis tick={{ fill: 'currentColor', fontSize: 11 }} allowDecimals={false} />
                  {/* Single series controlled by dropdown; green theme */}
                  <Bar dataKey={barMetric as any} name={barMetric.charAt(0).toUpperCase() + barMetric.slice(1)} fill={barMetric === 'renewals' ? '#2E7D32' : '#43A047'} />
                </BarChart>
              ) : (
                <BarChart data={monthlySeries} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eee" />
                  <XAxis dataKey="label" tick={{ fill: 'currentColor', fontSize: 11 }} />
                  <YAxis tick={{ fill: 'currentColor', fontSize: 11 }} allowDecimals={false} />
                  {/* Stacked gender breakdown for visitors (green shades) */}
                  <Bar dataKey="visitorsMale" stackId="vis" name="Male" fill="#2E7D32" />
                  <Bar dataKey="visitorsFemale" stackId="vis" name="Female" fill="#43A047" />
                  <Bar dataKey="visitorsOther" stackId="vis" name="Other" fill="#66BB6A" />
                  <Bar dataKey="visitorsUnspecified" stackId="vis" name="Unspecified" fill="#A5D6A7" />
                </BarChart>
              )}
            </ChartContainer>
          </CardContent>
        </Card>

        {/* Gender distribution pie for selected month */}
        <Card className="min-w-0 overflow-hidden">
          <CardHeader className="px-4 sm:px-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base sm:text-lg">Gender Distribution — {monthLabel}</CardTitle>
                <CardDescription>By selected activity</CardDescription>
              </div>
              <div className="w-full sm:w-[200px]">
                <Select value={pieMetric} onValueChange={(v) => setPieMetric(v as any)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select metric" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="registrations">Registrations</SelectItem>
                    <SelectItem value="renewals">Renewals</SelectItem>
                    <SelectItem value="borrows">Borrows</SelectItem>
                    <SelectItem value="visitors">Visitors</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardHeader>
          <CardContent className="px-2 sm:px-6">
            <ChartContainer config={{} as any} className="w-full aspect-auto h-64 sm:h-72">
              <PieChart>
                <Pie data={genderPieData} dataKey="value" nameKey="name" outerRadius="72%">
                  {genderPieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.fill as string} />
                  ))}
                </Pie>
                <ChartTooltip content={<ChartTooltipContent />} />
                <ChartLegend content={<ChartLegendContent />} />
              </PieChart>
            </ChartContainer>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

export default function KPIPage() {
  return (
    <ProtectedRoute requireAdmin>
      <KPIPageContent />
    </ProtectedRoute>
  )
}
