import Life from "@/life/ui/Life";

/** One page that holds nothing of his: only the lock. If anything ever makes it depend on a request, the build fails. */
export const dynamic = "error";

export default function Page() {
  return <Life />;
}
