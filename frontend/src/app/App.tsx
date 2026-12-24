import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createBrowserRouter,
  Link,
  RouterProvider,
  type RouteObject,
} from "react-router-dom";
import { ToastProvider } from "../shared/ui/Toast";
import { ContactDetailPage, ContactsPage } from "../features/contacts";
import { DashboardPage } from "../features/dashboard";
import { DealDetailPage, DealsPage } from "../features/deals";
import {
  OrganizationDetailPage,
  OrganizationsPage,
} from "../features/organizations";
import { PipelinePage } from "../features/pipeline";
import { Layout } from "./Layout";

export const routes: RouteObject[] = [
  {
    element: <Layout />,
    children: [
      { path: "/", element: <DashboardPage /> },
      { path: "/organizations", element: <OrganizationsPage /> },
      { path: "/organizations/:id", element: <OrganizationDetailPage /> },
      { path: "/contacts", element: <ContactsPage /> },
      { path: "/contacts/:id", element: <ContactDetailPage /> },
      { path: "/deals", element: <DealsPage /> },
      { path: "/deals/:id", element: <DealDetailPage /> },
      { path: "/pipeline", element: <PipelinePage /> },
      {
        path: "*",
        element: (
          <div className="state">
            That page doesn't exist. <Link to="/">Go to the dashboard</Link>.
          </div>
        ),
      },
    ],
  },
];

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { staleTime: 10_000, retry: false, refetchOnWindowFocus: false },
    },
  });
}

const queryClient = createQueryClient();
const router = createBrowserRouter(routes);

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </QueryClientProvider>
  );
}
