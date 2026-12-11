import {
  DirectionProvider as BaseDirectionProvider,
  useDirection,
} from "@base-ui/react/direction-provider";
import type * as React from "react";

function DirectionProvider(props: React.ComponentProps<typeof BaseDirectionProvider>) {
  return <BaseDirectionProvider {...props} />;
}

export { DirectionProvider, useDirection };
