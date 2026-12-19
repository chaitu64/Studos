import { Redirect } from 'expo-router';

export default function CreatePollRoute() {
  return <Redirect href={{ pathname: '/create', params: { type: 'poll' } } as never} />;
}
