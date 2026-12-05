"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { motion } from "framer-motion";

import EventCard from "../EventCard";
import Tentacle from "./Tentacle";
import { fetchEvents, formatEventDate } from "@/utils/events";
import type { Event } from "@/types/event";
import { cn } from "@/lib/utils";

type Side = "left" | "right";

function SectionLabel({ children }: { children: string }) {
  return (
    <div className="relative z-10 grid grid-cols-[4.5rem_1fr] items-center gap-x-3 md:flex md:justify-center">
      <span data-tentacle-anchor className="mx-auto h-4 w-4 rounded-full border-[3px] border-[#8a0b0b] bg-[#f7eeee] md:hidden" />
      <h2
        className="relative justify-self-start rounded-full bg-primary px-5 py-2 text-sm font-bold uppercase tracking-[0.2em] text-primary-foreground shadow-md md:px-8 md:py-3 md:text-xl"
      >
        <span data-tentacle-anchor className="absolute inset-0 hidden md:block" />
        {children}
      </h2>
    </div>
  );
}

function TimelineEvent({
  event,
  side,
  selected,
}: {
  event: Event;
  side: Side;
  selected: boolean;
}) {
  const { month, day } = formatEventDate(event.date);
  const isLeft = side === "left";

  return (
    <div
      id={`event-${event.slug}`}
      className="relative z-10 grid scroll-mt-28 grid-cols-[4.5rem_1fr] items-center gap-x-3 md:grid-cols-[1fr_14rem_1fr] md:gap-x-0"
    >
      <div
        data-tentacle-anchor
        className={cn(
          "col-start-1 row-start-1 flex h-14 w-14 flex-col items-center justify-center justify-self-center rounded-full border-[3px] border-[#8a0b0b] bg-[#f7eeee] leading-none text-primary shadow-md md:col-start-2 md:h-24 md:w-24",
          isLeft ? "md:-translate-x-20" : "md:translate-x-20",
        )}
      >
        <span className="text-[0.65rem] font-bold uppercase md:text-sm">{month}</span>
        <span className="font-heading text-xl font-black md:text-4xl">{day}</span>
      </div>

      <motion.div
        initial={{ opacity: 0, x: isLeft ? -40 : 40 }}
        whileInView={{ opacity: 1, x: 0 }}
        viewport={{ once: true, margin: "-80px" }}
        transition={{ duration: 0.5, ease: "easeOut" }}
        className={cn(
          "col-start-2 row-start-1 w-full max-w-md md:max-w-xl",
          isLeft
            ? "md:col-start-1 md:justify-self-end md:-rotate-1"
            : "md:col-start-3 md:justify-self-start md:rotate-1",
        )}
      >
        <div
          className={cn(
            "rounded-3xl bg-white p-4 shadow-[0_18px_40px_-18px_rgba(90,10,10,0.35)] ring-1 ring-[#8a0b0b]/10 md:p-6",
            selected && "ring-2 ring-primary",
          )}
        >
          <EventCard
            {...event}
            month={month}
            day={day}
            isExpanded={event.status === "upcoming" || selected}
          />
        </div>
      </motion.div>
    </div>
  );
}

export default function EventsTimeline({ selectedSlug }: { selectedSlug?: string | null }) {
  const [events, setEvents] = useState<Event[] | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchEvents()
      .then(setEvents)
      .catch(() => setEvents([]));
  }, []);

  const upcoming = useMemo(
    () =>
      (events ?? [])
        .filter((e) => e.status === "upcoming")
        .sort((a, b) => a.date.getTime() - b.date.getTime()),
    [events],
  );
  const past = useMemo(
    () =>
      (events ?? [])
        .filter((e) => e.status === "past")
        .sort((a, b) => b.date.getTime() - a.date.getTime()),
    [events],
  );

  useEffect(() => {
    if (!selectedSlug || !events) return;
    const timeout = setTimeout(() => {
      document
        .getElementById(`event-${selectedSlug}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 400);
    return () => clearTimeout(timeout);
  }, [selectedSlug, events]);

  // Cards alternate sides across both sections.
  const sideOf = (i: number): Side => (i % 2 === 0 ? "left" : "right");
  const total = upcoming.length + past.length;
  const tailDir = total > 0 && sideOf(total - 1) === "left" ? 1 : -1;

  return (
    <div className="relative overflow-x-clip bg-[#faf5f3] bg-[radial-gradient(#8a0b0b14_1px,transparent_1px)] [background-size:22px_22px]">
      <div ref={containerRef} className="relative mx-auto max-w-7xl px-4 pb-80 pt-12 md:px-8">
        <Tentacle containerRef={containerRef} version={events?.length ?? -1} tailDir={tailDir} />

        <header className="relative z-10 flex flex-col items-center text-center">
          <h2 className="font-heading text-6xl font-black tracking-tight text-primary md:text-9xl">
            Events
          </h2>
          <p className="mt-4 max-w-2xl text-lg text-secondary-foreground/80 md:text-2xl">
            Follow the tentacle through everything we have coming up, and everything we&apos;ve done so far.
          </p>
          <div className="relative mt-8 h-64 w-44 md:h-[26rem] md:w-72">
            <span data-tentacle-origin className="absolute left-[64%] top-[86%]" />
            <Image
              src="/utesca-mascot-team.png"
              alt="UTESCA mascot"
              fill
              priority
              sizes="(min-width: 768px) 18rem, 11rem"
              className="relative z-10 object-contain"
            />
          </div>
        </header>

        {events && (
          <div className="mt-16 space-y-14 md:space-y-16">
            <SectionLabel>Upcoming events</SectionLabel>
            {upcoming.length === 0 ? (
              <p className="relative z-10 mx-auto max-w-md rounded-3xl bg-white p-6 text-center text-secondary-foreground/80 shadow-md">
                No upcoming events right now. Check back soon!
              </p>
            ) : (
              upcoming.map((event, i) => (
                <TimelineEvent
                  key={event.id}
                  event={event}
                  side={sideOf(i)}
                  selected={event.slug === selectedSlug}
                />
              ))
            )}

            {past.length > 0 && <SectionLabel>Past events</SectionLabel>}
            {past.map((event, i) => (
              <TimelineEvent
                key={event.id}
                event={event}
                side={sideOf(upcoming.length + i)}
                selected={event.slug === selectedSlug}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
