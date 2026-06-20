import NextAuth from "next-auth";
import GoogleProvider from "next-auth/providers/google";

const handler = NextAuth({
  providers: [
    GoogleProvider({
  clientId: process.env.GOOGLE_CLIENT_ID,
  clientSecret: process.env.GOOGLE_CLIENT_SECRET,
  // Add this to increase the allowed time for the handshake
  httpOptions: {
    timeout: 10000, // Increased to 10 seconds
  },
}),
  ],
  callbacks: {
    async signIn({ account, profile }) {
      if (account.provider === "google") {
        const response = await fetch('http://127.0.0.1:3000/api/sync/google', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            googleId: profile.sub,
            fullName: profile.name,
            email: profile.email
          }),
        });
        return response.ok;
      }
      return true;
    },
    // Add these two callbacks to bridge the database user to the frontend:
    async jwt({ token, profile }) {
      if (profile) {
        token.googleId = profile.sub;
      }
      return token;
    },
    async session({ session, token }) {
      if (token) {
        session.user.id = token.googleId;
      }
      return session;
    }
  },
});

export { handler as GET, handler as POST };