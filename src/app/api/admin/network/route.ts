import { NextRequest, NextResponse } from 'next/server';
import os from 'os';
import { getCurrentUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

interface LanAddressItem {
  interfaceName: string;
  ip: string;
  url: string;
  isPreferred: boolean;
  isVirtual: boolean;
}

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    if (user.role !== 'admin') {
      return NextResponse.json(
        { error: 'Nur Administratoren duerfen Netzwerk-Informationen abrufen.' },
        { status: 403 }
      );
    }

    const reqHost = req.headers.get('host') || '127.0.0.1:3000';
    const portMatch = reqHost.match(/:(\d+)$/);
    const port = process.env.PORT || (portMatch ? portMatch[1] : '3000');
    const hostname = os.hostname();
    const appUrl = (process.env.APP_URL || '').trim();

    const ifaces = os.networkInterfaces();
    const candidates: LanAddressItem[] = [];

    for (const [ifaceName, list] of Object.entries(ifaces)) {
      if (!list) continue;
      for (const info of list) {
        const isV4 = info.family === 'IPv4' || (info.family as unknown) === 4;
        if (!isV4 || info.internal) continue;
        if (info.address.startsWith('169.254.')) continue; // Link-local ohne DHCP

        const lowerName = ifaceName.toLowerCase();
        const isVirtual =
          lowerName.includes('vethernet') ||
          lowerName.includes('wsl') ||
          lowerName.includes('docker') ||
          lowerName.includes('vbox') ||
          lowerName.includes('vmware') ||
          lowerName.includes('hyper-v') ||
          lowerName.includes('tailscale') ||
          lowerName.includes('zerotier') ||
          lowerName.includes('loopback');

        const isPrivateHome =
          info.address.startsWith('192.168.') ||
          info.address.startsWith('10.') ||
          /^172\.(1[6-9]|2\d|3[0-1])\./.test(info.address);

        candidates.push({
          interfaceName: ifaceName,
          ip: info.address,
          url: `http://${info.address}:${port}`,
          isPreferred: isPrivateHome && !isVirtual,
          isVirtual,
        });
      }
    }

    candidates.sort((a, b) => {
      if (a.isPreferred !== b.isPreferred) return a.isPreferred ? -1 : 1;
      if (a.isVirtual !== b.isVirtual) return a.isVirtual ? 1 : -1;
      if (a.ip.startsWith('192.168.') !== b.ip.startsWith('192.168.')) {
        return a.ip.startsWith('192.168.') ? -1 : 1;
      }
      return a.ip.localeCompare(b.ip);
    });

    return NextResponse.json(
      {
        hostname,
        port,
        platform: process.platform,
        appUrl: appUrl || null,
        lanAddresses: candidates,
        primaryLanUrl: candidates[0]?.url || `http://${hostname}:${port}`,
        firewallCommandWin: `netsh advfirewall firewall add rule name="HR Modular Cloud (Port ${port})" dir=in action=allow protocol=TCP localport=${port} profile=private`,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('GET /api/admin/network error:', err);
    return NextResponse.json(
      { error: 'Netzwerk-Informationen konnten nicht ermittelt werden.' },
      { status: 500 }
    );
  }
}
