import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';

import Login from './pages/Login.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import AlertsPage from './pages/AlertsPage.jsx';
import AlertsDetailsPage from './pages/AlertsDetailsPage.jsx';
import EventsPage from './pages/EventsPage.jsx';
import EventDetailsPage from './pages/EventDetailsPage.jsx';
import ReadableEventPage from './pages/ReadableEventPage.jsx';
import EndpointsPage from './pages/EndpointsPage.jsx';
import EndpointDetailsPage from './pages/EndpointDetailsPage.jsx';
import NetworkActivityPage from './pages/NetworkActivityPage.jsx';
import ReportsPage from './pages/ReportsPage.jsx';
import ThreatDetectionPage from './pages/ThreatDetectionPage.jsx';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<DashboardPage />} />

        <Route path="/alerts" element={<AlertsPage />} />
        <Route path="/alerts/:alertId" element={<AlertsDetailsPage />} />

        <Route path="/events" element={<EventsPage />} />
        <Route path="/events/:eventId" element={<EventDetailsPage />} />
        <Route path="/events/:eventId/readable" element={<ReadableEventPage />} />

        <Route path="/login" element={<Login />} />
        <Route path="/endpoints" element={<EndpointsPage />} />
        <Route path="/endpoints/:id" element={<EndpointDetailsPage />} />
        <Route path="/network" element={<NetworkActivityPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/threat" element={<ThreatDetectionPage />} />
      </Routes>
    </BrowserRouter>
  );
}
