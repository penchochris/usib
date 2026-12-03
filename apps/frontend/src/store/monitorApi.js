import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'

const API_URL = window.location.origin

export const monitorApi = createApi({
  reducerPath: 'monitorApi',
  baseQuery: fetchBaseQuery({ baseUrl: API_URL }),
  tagTypes: ['Status', 'Peers', 'Logs'],
  endpoints: (builder) => ({
    // GET: Obtener estado del monitor
    getStatus: builder.query({
      query: () => '/api/status',
      providesTags: ['Status'],
      pollingInterval: 5000, // Polling cada 5 segundos
    }),

    // GET: Obtener peers (lentos y baneados)
    getPeers: builder.query({
      query: () => '/api/peers',
      providesTags: ['Peers'],
      pollingInterval: 5000,
    }),

    // GET: Obtener logs
    getLogs: builder.query({
      query: () => '/api/logs',
      providesTags: ['Logs'],
      pollingInterval: 5000,
    }),

    // POST: Iniciar monitor
    startMonitor: builder.mutation({
      query: () => ({
        url: '/api/start',
        method: 'POST',
      }),
      invalidatesTags: ['Status', 'Peers', 'Logs'],
    }),

    // POST: Detener monitor
    stopMonitor: builder.mutation({
      query: () => ({
        url: '/api/stop',
        method: 'POST',
      }),
      invalidatesTags: ['Status', 'Peers', 'Logs'],
    }),

    // POST: Desbanear peer
    unbanPeer: builder.mutation({
      query: (ip) => ({
        url: '/api/unban',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ip }),
      }),
      invalidatesTags: ['Peers', 'Logs'],
    }),

    // GET: Obtener información de un peer baneado
    getPeerInfo: builder.query({
      query: (ip) => `/api/peer-info/${ip}`,
    }),
  }),
})

export const {
  useGetStatusQuery,
  useGetPeersQuery,
  useGetLogsQuery,
  useStartMonitorMutation,
  useStopMonitorMutation,
  useUnbanPeerMutation,
  useGetPeerInfoQuery,
  useLazyGetPeerInfoQuery,
} = monitorApi
