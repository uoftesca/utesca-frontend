'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';

import Footer from '@/components/Footer';
import Hero from '@/components/Hero';
import NavBar from '@/components/NavBar';
import EventsTimeline from '@/components/pages/events/timeline/EventsTimeline';

function EventsContent() {
    const searchParams = useSearchParams();
    // ?register= comes from the home page's RSVP button.
    const selectedSlug =
        searchParams.get('selected') ?? searchParams.get('register');

    return <EventsTimeline selectedSlug={selectedSlug} />;
}

export default function EventsPage() {
    return (
        <>
            <NavBar />
            <main>
                <Hero />
                <Suspense fallback={null}>
                    <EventsContent />
                </Suspense>
            </main>
            <Footer />
        </>
    );
}
