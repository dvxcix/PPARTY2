import './globals.css';

export const metadata = {
  title: 'HR Odds Drift Tracker',
  description: 'Matchup-level HR odds movement across sportsbooks',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
