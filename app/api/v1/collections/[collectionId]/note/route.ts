import { stampNoteRoute } from '@/src/server/stamps/notes';

interface Context { readonly params: Promise<{ readonly collectionId: string }> }
async function handle(request: Request, { params }: Context): Promise<Response> {
  return stampNoteRoute(request, (await params).collectionId);
}
export { handle as GET, handle as PUT, handle as DELETE };
