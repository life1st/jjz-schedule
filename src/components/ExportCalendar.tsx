import { useEffect, useMemo, useRef, useState } from 'react'
import Calendar from 'react-calendar'
import dayjs from 'dayjs'
import { Permit } from '../types/permit'
import { renderTileContent, getTileClassName } from '../utils/calendarRenderer'
import { CalendarLegend } from './CalendarLegend'
import { SummaryInfo } from './SummaryInfo'
import { Copyright } from './Copyright'
import 'react-calendar/dist/Calendar.css'
import { QRCodeSVG } from 'qrcode.react'

import { ExportDevice, DEVICE_CONFIGS } from '../constants/export'
import { serializePermits } from '../utils/shareUtils'

interface ExportCalendarProps {
  permits: Permit[]
  year: number
  device: ExportDevice
  id?: string
}

export const ExportCalendar = ({ permits, year, device, id = 'export-calendar' }: ExportCalendarProps) => {
  const [scale, setScale] = useState(1)
  const [config, setConfig] = useState(DEVICE_CONFIGS[device])
  const [isLoaded, setIsLoaded] = useState(false)

  const calendarRef = useRef<HTMLDivElement>(null)
  const headerRef = useRef<HTMLDivElement>(null)

  if (permits.length === 0) return null

  const isDesktop = device === 'desktop'

  // Filter permits that START in this year for the quota display
  const regularStarts = permits.filter(p => (!p.type || p.type === 'regular') && dayjs(p.startDate).year() === year)
  const regularCount = regularStarts.length
  const shiftCount = Math.floor(Math.max((regularCount - 1) / 12, 0))

  // Calculate range limited to the specific year
  const sortedPermits = [...permits].sort((a, b) => a.startDate.getTime() - b.startDate.getTime())
  
  // Find effective start and end month for the target year
  const yearStart = dayjs().year(year).startOf('year')
  const yearEnd = dayjs().year(year).endOf('year')

  // Filter permits that have any overlap with this year
  const yearPermits = sortedPermits.filter(p => {
    const pStart = dayjs(p.startDate)
    const pEnd = dayjs(p.endDate)
    return pStart.year() === year || pEnd.year() === year || (pStart.isBefore(yearStart) && pEnd.isAfter(yearEnd))
  })

  if (yearPermits.length === 0) return null

  let startMonth = dayjs(yearPermits[0].startDate).startOf('month')
  if (startMonth.year() < year) startMonth = yearStart.startOf('month')

  let endMonth = dayjs(yearPermits[yearPermits.length - 1].endDate).endOf('month')
  if (endMonth.year() > year) endMonth = yearEnd.endOf('month')


  const months = useMemo(() => {
    const months: Date[] = []
    let current = startMonth
    while (current.isBefore(endMonth) || current.isSame(endMonth, 'month')) {
      months.push(current.toDate())
      current = current.add(1, 'month')
    }
    return months
  }, [startMonth, endMonth])

  useEffect(() => {
    if (calendarRef.current && config.height) {
      const calendarRect = calendarRef.current.getBoundingClientRect()
      const nextScale = Number((config.height * 0.7 / calendarRect.height).toFixed(2))
      if (nextScale) {
        setScale(nextScale)
      }
    } else {
      setScale(1)
    }
  }, [config.height])

  useEffect(() => {
    const isAuto = device === 'auto'
    const isPreview = id === 'preview-calendar'

    const updateLayout = () => {
      if (isAuto) {
        const pageWidth = window.innerWidth
        const autoConfig = DEVICE_CONFIGS['auto']

        if (pageWidth < 768) {
          const horizontalPadding = isPreview ? 24 : 0
          setConfig({
            ...autoConfig,
            width: Math.max(300, pageWidth - horizontalPadding),
            cols: 1,
            padding: 16,
            scale: 0.7
          })
          return
        }

        const ITEM_WIDTH = 330
        const ITEM_HEIGHT = Math.floor((ITEM_WIDTH / 360) * 320)
        const headerRect = headerRef.current?.getBoundingClientRect()
        const rowCount = Math.max(1, Math.min(Math.floor(pageWidth / ITEM_WIDTH), 4))
        const calendarHeight = (12 / rowCount) * ITEM_HEIGHT
        const containerHeight = window.innerHeight - (headerRect?.height || 120) - (autoConfig.padding * 2 || 0)
        const computedScale = Number((containerHeight / calendarHeight).toFixed(2))

        setConfig({
          ...autoConfig,
          width: pageWidth,
          cols: rowCount,
          scale: Math.max(0.45, Math.min(computedScale, 1.2))
        })
      } else {
        setConfig(DEVICE_CONFIGS[device])
      }
    }

    updateLayout()
    setIsLoaded(true)

    if (isAuto) {
      window.addEventListener('resize', updateLayout)
    }
    return () => {
      if (isAuto) {
        window.removeEventListener('resize', updateLayout)
      }
      setIsLoaded(false)
    }
  }, [device, id])

  return (
    <div 
      id={id}
      className={`export-calendar-container device-${device} ${id === 'preview-calendar' ? 'is-preview' : ''}`}
      style={{
        width: config.width,
        height: config.height,
        padding: config.padding,
        '--export-scale': config.scale,
        justifyContent: 'flex-start',
        opacity: isLoaded ? 1 : 0
      } as React.CSSProperties}
    >
      <div className="export-header" ref={headerRef}>
        <div className="header-content">
          <div className="header-info">
            <h1>{year}年 进京证排期全览</h1>
            <SummaryInfo
              regularCount={regularCount}
              shiftCount={shiftCount}
            />
          </div>
          <div className="header-qr">
            <div className="qr-wrapper">
              <QRCodeSVG
                value={`${window.location.origin}${window.location.pathname}?data=${serializePermits(yearPermits)}`}
                size={Math.round(110 * config.scale)}
                level="M"
                bgColor="rgba(255,255,255,0.1)"
                fgColor="white"
              />
              <div className="qr-hint">查看该方案</div>
            </div>
          </div>
        </div>

      </div>

      <div className="export-grid-wrapper" ref={calendarRef} style={{ transform: `scale(${scale})` }}>
        <CalendarLegend className="export-legend" />
        <div className="export-grid" style={{ gridTemplateColumns: `repeat(${config.cols}, 1fr)` }}>
          {months.map((monthDate, index) => (
          <div key={index} className="single-calendar-wrapper export-item">
            <h3 className="calendar-month-title">
              {dayjs(monthDate).format('YYYY年 M月')}
            </h3>
            <Calendar
              activeStartDate={monthDate}
              calendarType="gregory"
              tileContent={(args) => renderTileContent(args.date)}
              tileClassName={(args) => getTileClassName(args.date, permits)}
              locale="zh-CN"
              showNavigation={false}
              showNeighboringMonth={false}
              formatDay={(_, date) => dayjs(date).format('D')}
            />
          </div>
        ))}
        </div>
      </div>

      <Copyright className="export-footer" style={{ marginTop: isDesktop ? -10 : '' }} />
    </div>
  )
}
