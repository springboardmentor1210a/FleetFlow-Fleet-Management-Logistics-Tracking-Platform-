import { ClipboardList, Navigation, ShieldCheck, Truck } from 'lucide-react'

export const rolePortals = [
  {
    slug: 'administrator',
    role: 'Administrator',
    title: 'Administrator',
    description: 'Full fleet access, account administration, and system controls.',
    Icon: ShieldCheck,
  },
  {
    slug: 'fleet-manager',
    role: 'Fleet Manager',
    title: 'Fleet Manager',
    description: 'Manage vehicles, drivers, maintenance, analytics, and fleet operations.',
    Icon: Truck,
  },
  {
    slug: 'dispatcher',
    role: 'Dispatcher',
    title: 'Dispatcher',
    description: 'Create shipments, assign drivers and vehicles, and coordinate deliveries.',
    Icon: ClipboardList,
  },
  {
    slug: 'driver',
    role: 'Driver',
    title: 'Driver',
    description: 'View assigned deliveries, update progress, share location, and track attendance.',
    Icon: Navigation,
  },
]

export const roleHome = {
  Administrator: '/dashboard',
  'Fleet Manager': '/dashboard',
  Dispatcher: '/dashboard',
  Driver: '/dashboard',
}

export const routeRoles = {
  '/dashboard': rolePortals.map(portal => portal.role),
  '/vehicles': ['Administrator', 'Fleet Manager', 'Dispatcher'],
  '/dispatchers': ['Administrator', 'Fleet Manager'],
  '/drivers': ['Administrator', 'Fleet Manager'],
  '/shipments': rolePortals.map(portal => portal.role),
  '/assignments': ['Administrator', 'Fleet Manager', 'Dispatcher'],
  '/tracking': rolePortals.map(portal => portal.role),
  '/attendance': ['Driver'],
  '/maintenance': ['Administrator', 'Fleet Manager'],
  '/background-jobs': ['Administrator', 'Fleet Manager'],
  '/reports': ['Administrator', 'Fleet Manager', 'Dispatcher'],
  '/settings': rolePortals.map(portal => portal.role),
  '/notifications': rolePortals.map(portal => portal.role),
}
