import { Redirect } from 'expo-router';

export default function CreateIdeaRoute() {
  return <Redirect href={{ pathname: '/create', params: { type: 'idea' } } as never} />;
}
