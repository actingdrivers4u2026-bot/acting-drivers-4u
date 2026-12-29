"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import AppHome from "@/components/AppHome";
import Landing from "@/components/Landing";
import { PageLoader } from "@/components/Loader";
import { useNative, wasInside } from "@/lib/native";

export default function Root() {
  const native = useNative();
  const router = useRouter();
  // on the website, going back from inside the app lands on the app's home, not on the page about the app
  const [inside, setInside] = useState<boolean | null>(null);
  useEffect(() => {
    const was = wasInside();
    setInside(was);
    if (native === false && was) router.replace("/home");
  }, [native, router]);
  if (native === null || inside === null || (!native && inside)) return <PageLoader />;
  // the website tells people about the app; the installed app opens straight on booking
  return native ? <AppHome tour /> : <Landing />;
}
